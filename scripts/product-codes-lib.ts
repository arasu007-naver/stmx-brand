// 상품 QR·바코드 생성의 순수 로직 (네트워크·DB 없음)
import QRCode from 'qrcode';
import bwipjs from 'bwip-js/node';
import { baseUrl } from './seed-lib';

const PREFIX = 'data:image/png;base64,';

export const qrPayloadOf = (id: string, publicBase: string): string =>
  `${baseUrl(publicBase)}/shop/products/${encodeURIComponent(id)}`;

export const barcodePayloadOf = (id: string): string => id;

export async function makeQrPng(payload: string): Promise<string> {
  const buf = await QRCode.toBuffer(payload, { type: 'png', errorCorrectionLevel: 'M', margin: 2, width: 256 });
  return PREFIX + buf.toString('base64');
}

export async function makeBarcodePng(payload: string): Promise<string> {
  const buf = await bwipjs.toBuffer({ bcid: 'code128', text: payload, includetext: true, scale: 3, height: 10 });
  return PREFIX + buf.toString('base64');
}
