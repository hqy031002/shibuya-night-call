const PBKDF2_ITERATIONS = 120000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

const encryptedBufferCache = new Map<string, ArrayBuffer>();

export class InvalidPasscodeError extends Error {
  constructor() {
    super('口令错误，请重试');
    this.name = 'InvalidPasscodeError';
  }
}

async function fetchEncryptedPayload(url: string): Promise<ArrayBuffer> {
  const cached = encryptedBufferCache.get(url);
  if (cached) return cached;

  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) {
    throw new Error(`资源加载失败 (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  encryptedBufferCache.set(url, buf);
  return buf;
}

export function prefetchFirstEncryptedPoster(url: string): void {
  void fetchEncryptedPayload(url).catch(() => undefined);
}

async function decryptPayload(payload: ArrayBuffer, passcode: string): Promise<ArrayBuffer> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('当前页面非 HTTPS 安全环境，无法解密');
  }
  if (payload.byteLength <= SALT_BYTES + IV_BYTES + 16) {
    throw new Error('加密数据损坏');
  }

  const bytes = new Uint8Array(payload);
  const salt = bytes.slice(0, SALT_BYTES);
  const iv = bytes.slice(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const ciphertextAndTag = bytes.slice(SALT_BYTES + IV_BYTES);

  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  try {
    return await subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertextAndTag);
  } catch {
    throw new InvalidPasscodeError();
  }
}

function bufferToImage(buf: ArrayBuffer): Promise<HTMLImageElement> {
  const blob = new Blob([buf], { type: 'image/jpeg' });
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

export async function unlockEncryptedPosters(
  urls: string[],
  rawPasscode: string
): Promise<HTMLImageElement[]> {
  const passcode = rawPasscode.trim();
  if (!passcode) {
    throw new Error('请输入访问口令');
  }
  if (urls.length === 0) {
    return [];
  }

  // 先校验证第 1 张（仅 ~171 KB），口令不对立刻拦截，避免浪费流量拉取其余写真与 3D 资源
  const firstPayload = await fetchEncryptedPayload(urls[0]);
  const firstPlain = await decryptPayload(firstPayload, passcode);

  const restPlain = await Promise.all(
    urls.slice(1).map(async (url) => {
      const payload = await fetchEncryptedPayload(url);
      return decryptPayload(payload, passcode);
    })
  );

  return Promise.all([firstPlain, ...restPlain].map((buf) => bufferToImage(buf)));
}
