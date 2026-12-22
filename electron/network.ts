import { request } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import { X509Certificate, createHash } from 'node:crypto';
import { z } from 'zod';
import { savedCard } from '../src/desktop/workflow';
import { card, type Reply, type VisualFailure } from '../src/desktop/contract';
export class Problem extends Error {}
export class PreviewProblem extends Problem {
  constructor(
    readonly reason: VisualFailure['reason'],
    message: string,
  ) {
    super(message);
  }
}
export class OfflineProblem extends Problem {}
export class TransportProblem extends OfflineProblem {}
export function transportFailure(error: unknown) {
  if (error instanceof TransportProblem) return true;
  if (!(error instanceof Error && 'code' in error)) return false;
  return [
    'ECONNRESET',
    'ECONNREFUSED',
    'ENOTFOUND',
    'ETIMEDOUT',
    'EAI_AGAIN',
    'ENETUNREACH',
    'EHOSTUNREACH',
    'EPIPE',
  ].includes(String(error.code));
}
export function networkError(error: unknown) {
  if (error instanceof OfflineProblem || transportFailure(error)) return true;
  if (!(error instanceof Error && 'code' in error)) return false;
  const code = String(error.code);
  return code.includes('CERT') || code.includes('TLS');
}

const connectionErrors = {
  maintenance: 'The server is undergoing maintenance. Try again later.',
  incompatible: 'The server needs an update or its report worker is unavailable.',
  busy: 'Another workflow is running.',
};
export class ConnectionProblem extends Problem {
  constructor(
    readonly connection: keyof typeof connectionErrors,
    readonly revision?: string,
  ) {
    super(connectionErrors[connection]);
  }
}
export const credentials = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).refine((value) => new URL(value).origin === value),
  certificate: z.string().max(16384).startsWith('-----BEGIN CERTIFICATE-----'),
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Credentials = z.infer<typeof credentials>;
export const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export const limits = z.object({
  inputFormats: z.array(z.string()).optional(),
  visualPreview: z.int().nonnegative().optional(),
  accountVersion: z.int().nonnegative().optional(),
  repairVersion: z.int().nonnegative().optional(),
  comparisonVersion: z.int().nonnegative().optional(),
  trialCasesVersion: z.int().nonnegative().optional(),
  trialVersion: z.int().nonnegative().optional(),
  aiWorkflowVersion: z.int().nonnegative().optional(),
  savedWorkflowVersion: z.int().nonnegative().optional(),
  workflowDeletionVersion: z.int().nonnegative().optional(),
  workflowMetadataVersion: z.int().nonnegative().optional(),
  uploadVersion: z.literal(2),
  inspectionReportVersion: z.literal(1),
  inspectionWorkflows: z
    .array(card)
    .max(2)
    .refine((items) => new Set(items.map((x) => x.project)).size === items.length),
  availableInputBytes: z.int().nonnegative(),
  availableReportInputBytes: z.int().nonnegative().optional(),
  maxInputBytes: z.int().positive().optional(),
  chunkBytes: z.int().min(1).max(4194304),
});
export const health = z.object({
  status: z.literal('ok'),
  activeJob: z.uuid().nullable(),
  signingIn: z.boolean().optional(),
  maintenance: z.boolean().optional(),
  // Older servers omit this field or report a development build. Never display arbitrary text.
  revision: z
    .string()
    .regex(/^[a-f0-9]{7,40}$/)
    .transform((id) => id.slice(0, 12))
    .optional()
    .catch(undefined),
});
type Options = {
  sent?: (bytes: number) => void;
  method?: 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  receive?: (chunk: Buffer) => Promise<void>;
  max?: number;
};
export class Api {
  private readonly pin: string;
  constructor(private readonly config: Credentials) {
    this.pin = new X509Certificate(config.certificate).fingerprint256;
  }
  async call(path: string, options: Options = {}): Promise<unknown> {
    const { body, signal, receive, max = 2 * 1024 * 1024 } = options;
    const binary = Buffer.isBuffer(body);
    const bytes =
      body === undefined ? undefined : binary ? body : Buffer.from(JSON.stringify(body));
    const endpoint = new URL(this.config.endpoint);
    endpoint.pathname = path.split('?')[0]!;
    endpoint.search = path.split('?')[1] ?? '';
    const response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
      const req = request(
        endpoint,
        {
          agent: false,
          signal,
          method: options.method ?? (binary ? 'PUT' : bytes ? 'POST' : 'GET'),
          ca: this.config.certificate,
          minVersion: 'TLSv1.2',
          checkServerIdentity: (host, peer) =>
            peer.fingerprint256 === this.pin
              ? checkServerIdentity(host, peer)
              : new OfflineProblem('Server certificate changed. Contact the installer.'),
          headers: {
            Authorization: 'Bearer ' + this.config.token,
            ...(bytes
              ? {
                  'Content-Type': binary ? 'application/octet-stream' : 'application/json',
                  'Content-Length': bytes.length,
                }
              : {}),
            ...(binary ? { 'X-Content-Sha256': digest(body) } : {}),
          },
        },
        resolve,
      );
      req.on('error', reject);
      req.setTimeout(30000, () =>
        req.destroy(new TransportProblem('Server timeout. Check the connection.')),
      );
      if (!options.sent || !bytes) req.end(bytes);
      else {
        let offset = 0;
        const send = () => {
          if (req.destroyed || signal?.aborted) return;
          const chunk = bytes.subarray(offset, offset + 128 * 1024);
          if (!chunk.length) {
            req.end();
            return;
          }
          req.write(chunk, (err) => {
            if (err || req.destroyed) return;
            offset += chunk.length;
            options.sent?.(offset);
            send();
          });
        };
        send();
      }
    });
    const code = response.statusCode ?? 500;
    if (code < 200 || code >= 300) {
      response.destroy();
      if (options.method === 'DELETE' && code === 404)
        throw new Problem('Workflow changed. Refresh workflows.');
      if (code === 401)
        throw new OfflineProblem('Authentication required. Check the installation settings.');
      if (path.startsWith('/v1/visual-preview/')) {
        if (code === 404 || code === 503)
          throw new PreviewProblem(
            'unavailable',
            'Document previews are unavailable. Contact the server operator.',
          );
        if (code === 413)
          throw new PreviewProblem('previewLimit', 'This file exceeds the server preview limits.');
        if (code === 429 || code === 409)
          throw new PreviewProblem('busy', 'Too many previews. Wait a minute and try again.');
        if (code === 422 || code === 400 || code === 415)
          throw new PreviewProblem(
            'invalid',
            'Unable to preview this file. Check its format and contents.',
          );
      }
      throw new Problem(
        new Map([
          [409, 'Server busy or request changed. Refresh workflows.'],
          [410, 'This result has expired.'],
          [413, 'These files exceed the server limit.'],
          [422, 'Check the workbook, template and date.'],
          [507, 'The server is out of working space.'],
        ]).get(code) ?? 'The server could not complete the request.',
      );
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const part of response) {
      const chunk = Buffer.from(part as Uint8Array);
      size += chunk.length;
      if (size > max) {
        if (path.startsWith('/v1/visual-preview/'))
          throw new PreviewProblem('previewLimit', 'This preview exceeds the response limit.');
        throw new Problem('Unexpected response size.');
      }
      if (receive) await receive(chunk);
      else chunks.push(chunk);
    }
    if (receive) return size;
    return JSON.parse(Buffer.concat(chunks).toString()) as unknown;
  }
  async catalog() {
    return { ...(await readCatalog(this)), endpoint: this.config.endpoint };
  }
}

export function requireServer(value: unknown) {
  const state = health.safeParse(value);
  if (!state.success) throw new ConnectionProblem('incompatible');
  const { maintenance, revision } = state.data;
  if (maintenance) throw new ConnectionProblem('maintenance', revision);
  return state.data;
}
export function requireLimits(value: unknown, revision?: string) {
  const caps = limits.safeParse(value);
  if (!caps.success) throw new ConnectionProblem('incompatible', revision);
  return caps.data;
}

export async function readCatalog(api: Pick<Api, 'call'>) {
  const { activeJob, signingIn, revision } = requireServer(await api.call('/health'));
  const features = requireLimits(await api.call('/capabilities'), revision);
  const saved = features.savedWorkflowVersion === 1;
  const authoring = saved && features.trialVersion === 1 && features.aiWorkflowVersion === 1;
  const custom = z
    .array(savedCard)
    .safeParse(saved ? await api.call('/workflows?view=desktop', { max: 8 * 1024 * 1024 }) : []);
  if (!custom.success) throw new ConnectionProblem('incompatible', revision);
  const busy = activeJob !== null || !!signingIn;
  return {
    connection: busy ? 'busy' : 'online',
    ...(revision && { revision }),
    catalog: features.inspectionWorkflows,
    busy,
    visualPreviewSupported: authoring && features.visualPreview === 1,
    accountSupported: features.accountVersion === 1,
    trialCasesSupported: authoring && features.trialCasesVersion === 1,
    comparisonSupported: authoring && features.comparisonVersion === 1,
    repairSupported: authoring && features.repairVersion === 1,
    deletionSupported: features.workflowDeletionVersion === 1,
    metadataSupported: saved && features.workflowMetadataVersion === 1,
    authoring,
    custom: custom.data,
  } satisfies Reply;
}
