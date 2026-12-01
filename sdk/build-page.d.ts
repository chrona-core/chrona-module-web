export interface BuildChronaPageOptions {
  entry: string;
  module: string;
  css?: string;
}

export interface BuiltChronaPage {
  javascript: string;
  css?: string;
}

export declare function buildChronaPage(options: BuildChronaPageOptions): Promise<BuiltChronaPage>;
