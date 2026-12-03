// The one function the portal uses from the qrcode package (MyCode.svelte). Declared here rather
// than through @types/qrcode, which brings Node's types into the whole site.
declare module 'qrcode' {
	export function toString(text: string, options: { type: 'svg'; margin?: number; errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'; color?: { dark?: string; light?: string } }): Promise<string>;
}
