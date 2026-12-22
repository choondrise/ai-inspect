import { extname } from 'node:path';
import { Api, Problem } from './network';
import { Jobs, type Result } from './jobs';
import { saveVerified, type Selected } from './files';
import type { Project } from '../src/desktop/contract';
export class Reports extends Jobs {
  private ready: Result | undefined;
  constructor(api: Api) {
    super(api);
  }
  async run(project: Project, date: string, files: [Selected, Selected]) {
    if (this.status.stage !== 'idle') throw new Problem('An operation is already active.');
    this.ready = undefined;
    const script = JSON.stringify({
      kind: 'inspection-report-v1',
      project,
      date,
      workbook: 'book.xlsx',
      previous: 'template.docx',
    });
    const result = await this.submit({
      project,
      script,
      inputs: files.map((file) => ({
        file,
        name: file.role === 'workbook' ? 'book.xlsx' : 'template.docx',
      })),
    });
    if (
      'question' in result ||
      result.outputs.length !== 1 ||
      !result.outputs[0]?.name.endsWith('.docx')
    )
      throw new Problem('Unexpected report output.');
    this.ready = result;
    return result.outputs[0].name;
  }
  get filename() {
    return this.ready?.outputs[0]?.name;
  }
  async save(path: string) {
    if (!this.ready) throw new Problem('No result ready.');
    return this.download(this.ready, 0, path);
  }
  async receive(
    job: Result,
    index: number,
    signal: AbortSignal,
    write: (data: Buffer) => Promise<void>,
    progress?: (bytes: number) => void,
  ) {
    const output = job.outputs[index]!;
    const base = '/jobs/' + job.id;
    await this.api.call(base + '/approve', {
      body: { resultHash: job.resultHash },
      signal,
      max: 4194304,
    });
    let received = 0;
    await this.api.call(base + '/artifacts/' + output.name, {
      signal,
      max: output.size,
      receive: async (data) => {
        await write(data);
        received += data.length;
        if (progress) progress(received);
        else
          this.status = {
            stage: 'downloading',
            percent: Math.floor((100 * received) / output.size),
          };
      },
    });
    signal.throwIfAborted();
  }
  async download(job: Result, index: number, path: string) {
    const output = job.outputs[index]!;
    return this.operation('downloading', async (signal) => {
      try {
        await saveVerified(
          path,
          output,
          (write) => this.receive(job, index, signal, write),
          extname(output.name).toLowerCase(),
        );
      } catch (error) {
        if (signal.aborted) throw new Problem('Download stopped.');
        throw error;
      }
    });
  }
}
