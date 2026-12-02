export interface BuildChronaPageOptions {
  entry: string;
  module: string;
  css?: string;
  vendorStyles?: readonly string[];
  vendorRoot?: string;
}

export interface BuiltChronaPage {
  javascript: string;
  css?: string;
  vendorCss?: string;
  vendorJavascript?: Record<string, string>;
}

export declare function buildChronaVendorJavascript(root: string, imports: Readonly<Record<string, readonly string[]>>): Promise<Record<string, string>>;

export declare function buildChronaPage(options: BuildChronaPageOptions): Promise<BuiltChronaPage>;
