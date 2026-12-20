// 일기 잠금: 무작위 '일기 열쇠'를 일기 비밀번호와 복구 열쇠 두 가지로 각각 감싸 서버에 둔다.
// 서버에는 암호문만 있으므로 비밀번호·복구 열쇠 없이는 서버 주인도 읽을 수 없다.
(() => {
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
// 글자가 고르게 나오도록 범위를 벗어난 값은 버리고 다시 뽑는다
const pick = () => { const max = 256 - 256 % ABC.length; let n; do n = rand(1)[0]; while (n >= max); return ABC[n % ABC.length]; };
const newRecovery = () => Array.from({ length: 24 }, (_, i) => pick() + (i % 4 === 3 && i < 23 ? "-" : "")).join("");
const clean = k => k.toUpperCase().replace(/[^A-Z0-9]/g, "");

async function derive(secret, salt) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(key, bytes) {
  const iv = rand(12);
  return { iv, data: new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)) };
}
const open = async (key, iv, data) => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data));

async function wrap(raw, secret) {
  const salt = rand(16), s = await seal(await derive(secret, salt), raw);
  return [b64(salt), b64(s.iv), b64(s.data)];
}
const use = raw => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

window.LOCK = {
  async create(password) {
    const raw = rand(32), recovery = newRecovery();
    const [pw_salt, pw_iv, pw_key] = await wrap(raw, password);
    const [rk_salt, rk_iv, rk_key] = await wrap(raw, clean(recovery));
    return { recovery, key: await use(raw), row: { pw_salt, pw_iv, pw_key, rk_salt, rk_iv, rk_key } };
  },
  async unlock(row, password) {
    return use(await open(await derive(password, un(row.pw_salt)), un(row.pw_iv), un(row.pw_key)));
  },
  // 복구 열쇠로 새 비밀번호 설정 (일기는 그대로)
  async recover(row, recovery, newPassword) {
    const raw = await open(await derive(clean(recovery), un(row.rk_salt)), un(row.rk_iv), un(row.rk_key));
    const [pw_salt, pw_iv, pw_key] = await wrap(raw, newPassword);
    return { key: await use(raw), row: { ...row, pw_salt, pw_iv, pw_key } };
  },
  async lockText(key, obj) { const s = await seal(key, enc.encode(JSON.stringify(obj))); return { iv: b64(s.iv), data: b64(s.data) }; },
  async openText(key, row) { return JSON.parse(dec.decode(await open(key, un(row.iv), un(row.data)))); },
  async lockBlob(key, blob) { const s = await seal(key, new Uint8Array(await blob.arrayBuffer())); return new Blob([s.iv, s.data]); },
  async openBlob(key, blob) { const u = new Uint8Array(await blob.arrayBuffer()); return new Blob([await open(key, u.subarray(0, 12), u.subarray(12))], { type: "image/jpeg" }); },
};
})();
