import { request } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import { X509Certificate, createHash } from 'node:crypto';
import { z } from 'zod';
import { savedCard } from '../src/desktop/workflow';
import { card } from '../src/desktop/contract';
export class Problem extends Error {}
export const credentials = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).refine((value) => new URL(value).origin === value),
  certificate: z.string().max(16384).startsWith('-----BEGIN CERTIFICATE-----'),
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
export type Credentials = z.infer<typeof credentials>;
export const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export const limits = z.object({
  accountVersion: z.number().optional(),
  repairVersion: z.number().optional(),
  trialVersion: z.number().optional(),
  savedWorkflowVersion: z.number().optional(),
  uploadVersion: z.literal(2),
  inspectionReportVersion: z.literal(1),
  inspectionWorkflows: z
    .array(card)
    .max(2)
    .refine((items) => new Set(items.map((x) => x.project)).size === items.length),
  availableInputBytes: z.int().nonnegative(),
  chunkBytes: z.int().min(1).max(4194304),
});
export const health = z.object({
  status: z.literal('ok'),
  activeJob: z.uuid().nullable(),
  signingIn: z.boolean().optional(),
});
type Options = {
  put?: boolean;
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
          method: binary || options.put ? 'PUT' : bytes ? 'POST' : 'GET',
          ca: this.config.certificate,
          minVersion: 'TLSv1.2',
          checkServerIdentity: (host, peer) =>
            peer.fingerprint256 === this.pin
              ? checkServerIdentity(host, peer)
              : new Problem('Server certificate changed. Contact the installer.'),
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
        req.destroy(new Problem('Server timeout. Check the connection.')),
      );
      req.end(bytes);
    });
    const code = response.statusCode ?? 500;
    if (code < 200 || code >= 300) {
      response.destroy();
      throw new Problem(
        new Map([
          [401, 'Authentication required. Check the installation settings.'],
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
      if (size > max) throw new Problem('Unexpected response size.');
      if (receive) await receive(chunk);
      else chunks.push(chunk);
    }
    if (receive) return size;
    return JSON.parse(Buffer.concat(chunks).toString()) as unknown;
  }
  async catalog() {
    const state = health.parse(await this.call('/health'));
    const caps = limits.safeParse(await this.call('/capabilities'));
    if (!caps.success)
      throw new Problem('The server needs an update or its report worker is unavailable.');
    const authoring = caps.data.trialVersion === 1;
    const custom = authoring
      ? z
          .array(savedCard)
          .parse(await this.call('/workflows?view=desktop', { max: 8 * 1024 * 1024 }))
      : [];
    return {
      catalog: caps.data.inspectionWorkflows,
      busy: state.activeJob !== null || !!state.signingIn,
      accountSupported: caps.data.accountVersion === 1,
      repairSupported: caps.data.repairVersion === 1,
      authoring,
      custom,
    };
  }
}
