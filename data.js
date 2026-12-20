// 서버와 주고받는 곳. config.js 가 비어 있으면 '예시 모드'(기기 메모리, 새로고침하면 사라짐).
(() => {
const C = window.CONFIG || {};
const must = r => { if (r.error) throw r.error; return r.data; };

function real() {
  const sb = window.supabase.createClient(C.url, C.key);
  const mail = id => id.trim().toLowerCase() + "@home.invalid";
  return {
    demo: false,
    async uid() { return (await sb.auth.getSession()).data.session?.user.id || null; },
    async signIn(id, pw) { must(await sb.auth.signInWithPassword({ email: mail(id), password: pw })); },
    async signUp(id, pw) {
      const r = await sb.auth.signUp({ email: mail(id), password: pw });
      if (r.error) must(await sb.auth.signInWithPassword({ email: mail(id), password: pw }));
    },
    async signOut() { await sb.auth.signOut(); },
    async list(t, eq = {}) {
      let q = sb.from(t).select("*");
      for (const k in eq) q = q.eq(k, eq[k]);
      if (t === "posts" || t === "coupons" || t === "allowance") q = q.order("created_at", { ascending: false });
      if (t === "replies") q = q.order("created_at");
      if (t === "diary") q = q.order("day");
      return must(await q.limit(1000));
    },
    async add(t, row) { must(await sb.from(t).insert(row)); },
    async put(t, row) { must(await sb.from(t).upsert(row)); },
    async edit(t, id, patch) { must(await sb.from(t).update(patch).eq("id", id)); },
    async del(t, eq) { let q = sb.from(t).delete(); for (const k in eq) q = q.eq(k, eq[k]); must(await q); },
    async rpc(f, a) { return must(await sb.rpc(f, a)); },
    async upload(bucket, path, blob) { must(await sb.storage.from(bucket).upload(path, blob, { upsert: false, contentType: blob.type || "application/octet-stream" })); },
    async download(bucket, path) { return must(await sb.storage.from(bucket).download(path)); },
    async remove(bucket, path) { must(await sb.storage.from(bucket).remove([path])); },
  };
}

function demo() {
  const now = () => new Date().toISOString(), id = () => crypto.randomUUID(), me = "u1", files = {};
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const next = new Date(Date.now() + 9 * 3600e3 + 864e5).toISOString().slice(0, 10);
  const post = o => ({ mode: "all", people: [], askees: [], done: false, visible_at: now(), created_at: now(), ...o });
  const T = {
    members: [["u1","엄마","🌷","parent"],["u2","아빠","🌳","parent"],["u3","첫째","🌱","child"],["u4","둘째","🐣","child"]].map(([id,name,emoji,role]) => ({ id, name, emoji, role, birthday: id === "u4" ? "2017-01-03" : "2014-05-02" })),
    posts: [
      post({ id: "p1", author: "u4", kind: "wish", body: "이번 주말에 다 같이 눈썰매 타러 가고 싶어" }),
      post({ id: "p2", author: "u1", kind: "thanks", body: "첫째가 말없이 설거지해 줘서 정말 고마웠어 🥹" }),
      post({ id: "p3", author: "u4", kind: "question", body: "이번 생일에 뭐 갖고 싶어?", askees: ["u1"], mode: "only", people: ["u1"] }),
    ],
    replies: [{ id: "r1", post_id: "p1", author: "u2", body: "토요일 아침에 출발!", created_at: now() }],
    hearts: [{ post_id: "p2", member: "u3" }],
    weather: [["u2","⛅","피곤해"],["u3","🌧️","안아 줘"],["u4","🌈","신나!"]].map(([member,icon,note]) => ({ member, day, icon, note })),
    reactions: [], answers: [{ day, member: "u2", body: "아빠가 양말을 짝짝이로 신은 날" }],
    coupons: [{ id: "c1", from_member: "u3", to_member: "u1", title: "설거지 면제권", used_at: null, confirmed_at: null, created_at: now() },
              { id: "c2", from_member: "u1", to_member: "u4", title: "간식 고르기권", used_at: now(), confirmed_at: null, created_at: now() }],
    events: [{ id: "e1", author: "u1", title: "수영 학원", day, at: "14:00", people: ["u3"], weekly: true },
             { id: "e2", author: "u1", title: "치과", day: next, at: "16:00", people: ["u4"], weekly: false }],
    allowance: [{ id: "a1", child: "u3", parent: "u1", amount: 8000, reason: "미술 준비물", open: false, status: "wait", paid: 0, comment: "", created_at: now() }],
    diary: [], diary_keys: [], push_subs: [],
  };
  const match = (r, eq) => Object.keys(eq).every(k => r[k] === eq[k]);
  const seen = p => p.author === me || (new Date(p.visible_at) <= new Date() && (p.mode === "all" || (p.mode === "only") === p.people.includes(me)));
  const defaults = { posts: "author", events: "author", allowance: "child", replies: "author", hearts: "member", weather: "member", answers: "member", reactions: "from_member", coupons: "from_member", diary: "member", diary_keys: "member" };
  const fill = (t, row) => {
    const r = { id: id(), created_at: now(), ...row };
    if (defaults[t]) r[defaults[t]] ??= me;
    if (t === "posts") {
      r.visible_at = new Date(Date.now() + ({ hurt: 864e5, capsule: 365 * 864e5, birthday: 14 * 864e5 }[r.kind] || 0)).toISOString();
      r.mode ??= "all"; r.people ??= []; r.askees ??= [];
      if (r.kind === "capsule") { r.mode = "only"; r.people = [r.target]; }
    }
    if (t === "allowance") Object.assign(r, { status: "wait", paid: 0, comment: "" });
    return r;
  };
  const keys = { weather: ["member","day"], diary: ["member","day"], diary_keys: ["member"], answers: ["day","member"], push_subs: ["endpoint"] };
  return {
    demo: true,
    async uid() { return me; },
    async signIn() {}, async signUp() {}, async signOut() {},
    async list(t, eq = {}) {
      let rows = T[t].filter(r => match(r, eq));
      if (t === "posts") rows = rows.filter(seen).sort((a, b) => b.created_at.localeCompare(a.created_at));
      if (t === "allowance") rows = rows.filter(r => r.child === me || r.parent === me || r.open);
      if (t === "answers") rows = rows.filter(r => r.member === me || T.answers.some(a => a.day === r.day && a.member === me));
      return structuredClone(rows);
    },
    async add(t, row) { T[t].push(fill(t, row)); },
    async put(t, row) {
      const r = { ...row }; r[defaults[t]] ??= me;
      const i = T[t].findIndex(x => keys[t].every(k => x[k] === r[k]));
      if (i < 0) T[t].push(r); else T[t][i] = r;
    },
    async edit(t, i, patch) { Object.assign(T[t].find(r => r.id === i), patch); },
    async del(t, eq) { T[t] = T[t].filter(r => !match(r, eq)); },
    async rpc(f, a) {
      if (f === "answer_count") return T.answers.filter(x => x.day === a.p_day).length;
      if (f === "decide_allowance") Object.assign(T.allowance.find(x => x.id === a.p_id), { status: a.p_status, comment: a.p_comment, decided_at: now(), paid: a.p_status === "ok" ? T.allowance.find(x => x.id === a.p_id).amount : a.p_status === "part" ? a.p_paid : 0 });
      if (f === "grant_wish") T.posts.find(p => p.id === a.p_id).done = true;
      if (f === "use_coupon") T.coupons.find(c => c.id === a.p_id).used_at = now();
      if (f === "confirm_coupon") T.coupons.find(c => c.id === a.p_id).confirmed_at = now();
      return "ok";
    },
    async upload(b, p, blob) { files[b + "/" + p] = blob; },
    async download(b, p) { return files[b + "/" + p]; },
    async remove(b, p) { delete files[b + "/" + p]; },
  };
}
window.DB = C.url && C.key ? real() : demo();
})();
