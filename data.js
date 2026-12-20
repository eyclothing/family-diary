// 서버와 주고받는 곳. config.js 가 비어 있으면 '예시 모드'(기기 메모리, 새로고침하면 사라짐).
(() => {
const C = window.CONFIG || {};
const must = r => { if (r.error) throw r.error; return r.data; };

function real() {
  // 로그아웃을 누르기 전까지는 다시 열어도 로그인 유지
  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, storage: localStorage } });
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
    async password(old, pw) {
      const email = (await sb.auth.getSession()).data.session.user.email;
      must(await sb.auth.signInWithPassword({ email, password: old }));
      must(await sb.auth.updateUser({ password: pw }));
    },
    async list(t, eq = {}) {
      // 서버는 한 번에 1000줄까지만 주므로 끝까지 나눠 읽는다
      const rows = [];
      for (let from = 0; ; from += 1000) {
        let q = sb.from(t).select("*");
        for (const k in eq) q = q.eq(k, eq[k]);
        if (t === "posts" || t === "coupons" || t === "allowance" || t === "errands" || t === "points" || t === "point_requests") q = q.order("created_at", { ascending: false }).order("id");
        if (t === "replies" || t === "chats" || t === "chat_rooms") q = q.order("created_at").order("id");
        if (t === "chat_members") q = q.order("room").order("member");
        if (t === "diary") q = q.order("day").order("member");
        if (t === "hearts") q = q.order("post_id").order("member");
        if (t === "events" || t === "reactions") q = q.order("id");
        if (t === "answers") q = q.order("day").order("member");
        if (t === "event_exceptions") q = q.order("event_id").order("day");
        if (t === "members") q = q.order("created_at").order("id");
        if (t === "weather") q = q.order("member").order("day");
        const page = must(await q.range(from, from + 999));
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    },
    async add(t, row) { must(await sb.from(t).insert(row)); },
    // 채팅: 최근 글만 읽고(방 null = 가족 모두, 안 주면 내 모든 방), 바뀌면 바로 알려 준다
    async chats(room, n = 200) {
      let q = sb.from("chats").select("*");
      if (room === null) q = q.is("room", null); else if (room) q = q.eq("room", room);
      return must(await q.order("created_at", { ascending: false }).limit(n)).reverse();
    },
    watch(t, fn) {
      sb.auth.getSession().then(({ data }) => {
        if (data.session) sb.realtime.setAuth(data.session.access_token);
        sb.channel(t).on("postgres_changes", { event: "*", schema: "public", table: t }, fn).subscribe(s => { if (s === "SUBSCRIBED") fn(); });
      });
    },
    async put(t, row) { must(await sb.from(t).upsert(row)); },
    async edit(t, id, patch) { must(await sb.from(t).update(patch).eq("id", id)); },
    async del(t, eq) { let q = sb.from(t).delete(); for (const k in eq) q = q.eq(k, eq[k]); must(await q); },
    async rpc(f, a) { return must(await sb.rpc(f, a)); },
    async ping(body) { await sb.functions.invoke("notify", { body }).catch(() => {}); },
    async upload(bucket, path, blob) { must(await sb.storage.from(bucket).upload(path, blob, { upsert: false, contentType: blob.type || "application/octet-stream" })); },
    async download(bucket, path) { return must(await sb.storage.from(bucket).download(path)); },
    async remove(bucket, path) { must(await sb.storage.from(bucket).remove([path])); },
  };
}

function demo() {
  const now = () => new Date().toISOString(), id = () => crypto.randomUUID(), me = "u1", files = {};
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const next = new Date(Date.now() + 9 * 3600e3 + 864e5).toISOString().slice(0, 10);
  const dow = new Date(day + "T00:00").getDay(), past = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const later = new Date(Date.now() + 9 * 3600e3 + 5 * 864e5).toISOString().slice(0, 10);
  const post = o => ({ mode: "all", people: [], askees: [], done: false, visible_at: now(), created_at: now(), ...o });
  const T = {
    members: [["u1","엄마","🌷","parent"],["u2","아빠","🌳","parent"],["u3","첫째","🌱","child"],["u4","둘째","🐣","child"]].map(([id,name,emoji,role]) => ({ id, name, emoji, role, birthday: id === "u4" ? "2017-01-03" : "2014-05-02" })),
    posts: [
      post({ id: "p1", author: "u4", kind: "wish", body: "이번 주말에 다 같이 눈썰매 타러 가고 싶어" }),
      post({ id: "p2", author: "u1", kind: "thanks", body: "첫째가 말없이 설거지해 줘서 정말 고마웠어 🥹" }),
      post({ id: "p9", author: "u2", kind: "capsule", target: "u1", mode: "only", people: ["u1"], body: "(잠긴 편지)", visible_at: later + "T00:00:00+09:00" }),
      post({ id: "p3", author: "u4", kind: "question", body: "이번 생일에 뭐 갖고 싶어?", askees: ["u1"], mode: "only", people: ["u1"] }),
    ],
    replies: [{ id: "r1", post_id: "p1", author: "u2", body: "토요일 아침에 출발!", created_at: now() }],
    hearts: [{ post_id: "p2", member: "u3" }],
    weather: [["u2","⛅","피곤해"],["u3","🌧️","안아 줘"],["u4","🌈","신나!"]].map(([member,icon,note]) => ({ member, day, icon, note })),
    reactions: [], answers: [{ day, member: "u2", body: "아빠가 양말을 짝짝이로 신은 날" }],
    coupons: [{ id: "c1", from_member: "u3", to_member: "u1", title: "설거지 면제권", used_at: null, confirmed_at: null, created_at: now() },
              { id: "c2", from_member: "u1", to_member: "u4", title: "간식 고르기권", used_at: now(), confirmed_at: null, created_at: now() }],
    events: [["e1","u1","수영 학원",[dow,(dow+3)%7],"14:00","15:00",["u3"]], ["e3","u1","영어 학원",[1,2,3,4,5],"16:00","17:30",["u4"]],
             ["e4","u2","아빠 운동",[1,3,5],"07:00","08:00",["u2"]], ["e5","u1","온 가족 아침 먹기",[dow],"09:00","10:00",[]]]
             .map(([id, author, title, days, at, end_at, people]) => ({ id, author, title, day: past, days, at, end_at, people, weekly: true, until: null }))
             .concat({ id: "e2", author: "u1", title: "치과", day: next, at: "16:00", people: ["u4"], weekly: false }),
    event_exceptions: [{ event_id: "e1", day, skip: false, at: "15:30", end_at: "16:30" }, { event_id: "e3", day: next, skip: true, at: null, end_at: null }],
    allowance: [{ id: "a1", child: "u3", parent: "u1", amount: 8000, reason: "미술 준비물", open: false, status: "wait", paid: 0, comment: "", created_at: now() }],
    errands: [["r1","u1","u3","분리수거",0,null,null], ["r2","u2",null,"택배 찾아오기",-1,null,null], ["r3","u3","u1","학원비 결제",3,null,null], ["r4","u1","u4","신발 정리",null,"u4",1]]
      .concat([["t1","u3","u1","우산 챙기기",0,null,null], ["t2","u1","u3","수학 숙제",0,null,null], ["t3","u1","u1","약 먹기",0,"u1",1], ["t4","u2","u1","관리비 확인",-1,null,null], ["t5","u3","u2","준비물 사 오기",0,null,null], ["t6","u1","u3","체육복 챙기기",2,null,null]])
      .map(([id, author, target, title, n, taker, done]) => ({ must: id[0] === "t", id, author, target, title, due: n == null ? null : new Date(Date.now() + 9 * 3600e3 + n * 864e5).toISOString().slice(0, 10), taker, done_at: done ? now() : null, thanked_at: null, created_at: now() })),
    points: [["u3",3,"동생 돌보기"],["u3",2,"설거지"],["u3",-2,"약속 안 지킴"],["u3",9,"시험 준비 열심히"],["u4",4,"장난감 정리"]].map(([child, delta, reason], i) => ({ id: "pt" + i, child, delta, reason, by_member: "u1", errand_id: null, created_at: new Date(Date.now() - (6 - i) * 36e5).toISOString() })).reverse(),
    point_presets: [["동생 돌보기",3],["설거지",2],["약속 안 지킴",-2]].map(([label, delta], i) => ({ id: "pp" + i, label, delta })),
    point_settings: [{ one: 1, share: false }],
    point_requests: [{ id: "rq1", child: "u3", points: 2, reason: "설거지 했어요", status: "wait", paid: 0, created_at: new Date().toISOString() }],
    chats: [["u2","오늘 저녁 뭐 먹을까? 🍲",40],["u4","떡볶이!!",38],["u1","좋아, 6시까지 들어와",35],["u3","네 👍",3]].concat([["u3","엄마 내일 준비물 있어요",12,"rm1"]]).map(([author, body, m, room], i) => ({ id: "ch" + i, author, body, room: room || null, created_at: new Date(Date.now() - m * 6e4).toISOString() })),
    chat_rooms: [{ id: "rm1", members_key: "u1,u3", created_at: new Date(Date.now() - 864e5).toISOString() }],
    chat_members: [{ room: "rm1", member: "u1" }, { room: "rm1", member: "u3" }],
    diary: [], diary_keys: [], push_subs: [],
  };
  const match = (r, eq) => Object.keys(eq).every(k => r[k] === eq[k]);
  const seen = p => p.author === me || (new Date(p.visible_at) <= new Date() && (p.mode === "all" || (p.mode === "only") === p.people.includes(me)));
  const defaults = { posts: "author", events: "author", errands: "author", allowance: "child", point_requests: "child", chats: "author", replies: "author", hearts: "member", weather: "member", answers: "member", reactions: "from_member", coupons: "from_member", diary: "member", diary_keys: "member" };
  const fill = (t, row) => {
    const r = { id: id(), created_at: now(), ...row };
    if (defaults[t]) r[defaults[t]] ??= me;
    if (t === "posts") {
      r.visible_at = new Date(Date.now() + ({ hurt: 864e5, capsule: 365 * 864e5, birthday: 14 * 864e5 }[r.kind] || 0)).toISOString();
      r.mode ??= "all"; r.people ??= []; r.askees ??= [];
      if (r.kind === "capsule") { r.mode = "only"; r.people = [r.target]; if (r.open_on) r.visible_at = new Date(Math.max(Date.now(), Date.parse(r.open_on + "T00:00:00+09:00"))).toISOString(); }
    }
    if (t === "allowance") Object.assign(r, { status: "wait", paid: 0, comment: "" });
    return r;
  };
  const keys = { weather: ["member","day"], diary: ["member","day"], diary_keys: ["member"], answers: ["day","member"], push_subs: ["endpoint"], event_exceptions: ["event_id","day"], point_settings: ["one"] };
  // 예시 사진: 사진처럼 보이도록 그때그때 그린다 (화면 확인용)
  const draw = paint => {
    const c = document.createElement("canvas"); c.width = c.height = 600;
    const g = c.getContext("2d");
    const fill = (color, f) => { g.fillStyle = color; g.beginPath(); f(); g.fill(); };
    const circle = (x, y, r, color) => fill(color, () => g.arc(x, y, r, 0, 7));
    const sky = (top, bottom) => { const s = g.createLinearGradient(0, 0, 0, 600); s.addColorStop(0, top); s.addColorStop(1, bottom); g.fillStyle = s; g.fillRect(0, 0, 600, 600); };
    paint({ g, fill, circle, sky });
    for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? "#ffffff14" : "#00000014"; g.fillRect((i * 137) % 600, (i * 71 + i / 600 * 13) % 600, 2, 2); }
    return new Promise(ok => c.toBlob(ok, "image/jpeg", .85));
  };
  [["u3","눈사람 만들었어!", ({ g, fill, circle, sky }) => { sky("#6fa8dc", "#dbeaf7"); circle(470, 110, 55, "#fff3c4");
      fill("#c5d6e6", () => { g.moveTo(0, 390); g.quadraticCurveTo(200, 250, 420, 370); g.quadraticCurveTo(520, 320, 600, 350); g.lineTo(600, 600); g.lineTo(0, 600); });
      fill("#f4f8fb", () => { g.moveTo(0, 440); g.quadraticCurveTo(300, 370, 600, 460); g.lineTo(600, 600); g.lineTo(0, 600); });
      circle(230, 430, 92, "#fff"); circle(230, 300, 64, "#fff"); circle(208, 288, 7, "#222"); circle(252, 288, 7, "#222"); fill("#e8802a", () => { g.moveTo(228, 305); g.lineTo(290, 318); g.lineTo(228, 322); }); g.fillStyle = "#c0392b"; g.fillRect(172, 345, 118, 22); }],
   ["u4","놀이터에서", ({ g, fill, circle, sky }) => { sky("#8cc7f2", "#e9f6ff"); for (const [x, y, r] of [[130,120,40],[175,105,52],[225,125,38],[430,170,34],[470,160,42]]) circle(x, y, r, "#ffffffee");
      g.fillStyle = "#79a84f"; g.fillRect(0, 420, 600, 180); g.fillStyle = "#7a5536"; g.fillRect(118, 300, 30, 150); for (const [x, y, r] of [[130,260,85],[80,300,55],[190,300,60]]) circle(x, y, r, "#4f8a3c");
      circle(400, 360, 42, "#f1c7a3"); fill("#e2574c", () => g.roundRect(355, 400, 90, 120, 30)); fill("#3b2a20", () => g.arc(400, 345, 44, 3.14, 6.28)); circle(505, 480, 34, "#f2c230"); }],
   ["u2","오늘 저녁은 삼겹살", ({ g, fill, circle, sky }) => { sky("#8a5a3b", "#5e3a26"); circle(300, 300, 235, "#2b2b2e"); circle(300, 300, 205, "#46464b");
      for (let i = 0; i < 5; i++) { fill("#c9846a", () => g.roundRect(160, 165 + i * 58, 280, 40, 16)); fill("#f0d3b8", () => g.roundRect(175, 175 + i * 58, 250, 11, 6)); fill("#7b4128", () => g.roundRect(190, 195 + i * 58, 190, 6, 3)); }
      circle(80, 90, 65, "#f3efe6"); circle(80, 90, 45, "#6fa04a"); circle(525, 505, 62, "#f3efe6"); circle(525, 505, 44, "#c4452f"); }],
   ["u1","노을 바다", ({ g, fill, circle, sky }) => { sky("#3b4a86", "#f6a45c"); circle(300, 330, 80, "#ffe0a3"); g.fillStyle = "#2f4a6d"; g.fillRect(0, 350, 600, 250);
      for (let i = 0; i < 14; i++) { g.fillStyle = "#ffd28a" + (i % 2 ? "99" : "66"); g.fillRect(300 - 90 + i * 4, 362 + i * 14, 180 - i * 8, 5); }
      fill("#1f1c2b", () => { g.moveTo(0, 510); g.quadraticCurveTo(220, 450, 600, 560); g.lineTo(600, 600); g.lineTo(0, 600); }); circle(150, 430, 20, "#1f1c2b"); g.fillRect(136, 445, 28, 60); circle(195, 455, 15, "#1f1c2b"); g.fillRect(185, 466, 21, 40); }],
  ].forEach(([author, body, paint], i) => {
    const path = author + "/s" + i + ".jpg", at = new Date(Date.now() - (i + 1) * 36e5).toISOString();
    files["shared/" + path] = files["shared/" + path.replace(".jpg", "_t.jpg")] = draw(paint);
    T.posts.push(post({ id: "ph" + i, author, kind: "thanks", body, photo: path, created_at: at, visible_at: at }));
  });
  return {
    demo: true,
    async uid() { return me; },
    async signIn() {}, async signUp() {}, async signOut() {}, async password() {},
    async list(t, eq = {}) {
      let rows = T[t].filter(r => match(r, eq));
      if (t === "posts") rows = rows.filter(seen).sort((a, b) => b.created_at.localeCompare(a.created_at));
      if (t === "replies" || t === "hearts") rows = rows.filter(r => T.posts.some(p => p.id === r.post_id && seen(p)));
      if (t === "allowance") rows = rows.filter(r => r.child === me || r.parent === me || r.open);
      if (t === "chat_rooms" || t === "chat_members") rows = rows.filter(r => T.chat_members.some(x => x.room === (r.room || r.id) && x.member === me));
      if (t === "point_requests") rows = rows.filter(r => r.child === me || T.members.find(m => m.id === me).role === "parent").map(r => ({ status: "wait", paid: 0, ...r }));
      if (t === "points") rows = rows.filter(r => r.child === me || T.members.find(m => m.id === me).role === "parent" || T.point_settings[0].share);
      if (t === "answers") rows = rows.filter(r => r.member === me || T.answers.some(a => a.day === r.day && a.member === me));
      return structuredClone(rows);
    },
    async add(t, row) { T[t].push(fill(t, row)); },
    async chats(room, n = 200) {
      const mine = T.chat_members.filter(x => x.member === me).map(x => x.room);
      return structuredClone(T.chats.filter(c => (!c.room || mine.includes(c.room)) && (room === undefined || (c.room || null) === room))
        .sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-n));
    },
    watch() {},
    async put(t, row) {
      const r = { ...row }; if (defaults[t]) r[defaults[t]] ??= me;
      const i = T[t].findIndex(x => keys[t].every(k => x[k] === r[k]));
      if (i < 0) T[t].push(r); else T[t][i] = r;
    },
    async edit(t, i, patch) { Object.assign(T[t].find(r => r.id === i), patch); },
    async del(t, eq) { T[t] = T[t].filter(r => !match(r, eq)); },
    async rpc(f, a) {
      if (f === "open_room") {
        const ids = T.members.map(m => m.id).filter(i => i === me || a.p_members.includes(i));
        if (ids.length === T.members.length) return null;
        let r = T.chat_rooms.find(x => x.members_key === ids.join(","));
        if (!r) { r = { id: id(), members_key: ids.join(","), created_at: now() }; T.chat_rooms.push(r); ids.forEach(member => T.chat_members.push({ room: r.id, member })); }
        return r.id;
      }
      if (f === "answer_count") return T.answers.filter(x => x.day === a.p_day).length;
      const addPoint = o => { const r = { id: id(), errand_id: null, created_at: now(), ...o }; T.points.unshift(r); return r.id; };
      const balance = c => T.points.filter(x => x.child === c).reduce((n, x) => n + x.delta, 0);
      if (f === "change_points") {
        const r = T.points.find(x => x.id === a.p_id);
        if (!r || r.allowance_id || r.peer) return "no";
        if (balance(r.child) - r.delta + (a.p_delta || 0) < 0) return "low";
        if (a.p_delta === null) T.points = T.points.filter(x => x !== r); else Object.assign(r, { delta: a.p_delta, reason: a.p_reason });
        return "ok";
      }
      if (f === "gift_points") {
        const free = balance(me) - T.allowance.filter(x => x.child === me && x.points && x.status === "wait").reduce((n, x) => n + x.points, 0);
        if (a.p_amount > free) return "low";
        addPoint({ child: me, delta: -a.p_amount, reason: a.p_reason, peer: a.p_to, by_member: me });
        return addPoint({ child: a.p_to, delta: a.p_amount, reason: a.p_reason, peer: me, by_member: me });
      }
      if (f === "decide_point_request") {
        const r = T.point_requests.find(x => x.id === a.p_id);
        if (!r || (r.status || "wait") !== "wait") return "no";
        Object.assign(r, { status: a.p_ok ? "ok" : "no", paid: a.p_ok ? a.p_points : 0 });
        return a.p_ok ? addPoint({ child: r.child, delta: a.p_points, reason: r.reason, by_member: me }) : "rejected";
      }
      if (f === "give_points") {
        if (a.p_errand && T.points.some(x => x.errand_id === a.p_errand)) return "given";
        const d = Math.max(a.p_delta, -balance(a.p_child));
        return d ? addPoint({ child: a.p_child, delta: d, reason: a.p_reason, by_member: me, errand_id: a.p_errand || null }) : "zero";
      }
      if (f === "decide_allowance") { const r = T.allowance.find(x => x.id === a.p_id), used = (a.p_status === "ok" ? r.amount : a.p_status === "part" ? a.p_paid : 0) / 100; if (r.points && used) addPoint({ child: r.child, delta: -used, reason: "용돈으로 바꿈", by_member: me, allowance_id: r.id }); }
      if (f === "decide_allowance") Object.assign(T.allowance.find(x => x.id === a.p_id), { status: a.p_status, comment: a.p_comment, decided_at: now(), paid: a.p_status === "ok" ? T.allowance.find(x => x.id === a.p_id).amount : a.p_status === "part" ? a.p_paid : 0 });
      if (f === "pending_letters") return T.posts.filter(p => p.kind === "capsule" && p.target === me && new Date(p.visible_at) > new Date()).map(p => ({ id: p.id, open_day: new Date(Date.parse(p.visible_at) + 9 * 3600e3).toISOString().slice(0, 10) }));
      if (f === "errand_act") {
        const e = T.errands.find(x => x.id === a.p_id);
        if (a.p_act === "accept") e.taker = me;
        else if (a.p_act === "done") Object.assign(e, { taker: me, done_at: now() });
        else if (a.p_act === "undo") e.done_at = null;
        else if (a.p_act === "carry") e.due = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
        else if (a.p_act === "drop") T.errands = T.errands.filter(x => x !== e);
        else e.thanked_at = now();
      }
      if (f === "grant_wish") T.posts.find(p => p.id === a.p_id).done = true;
      if (f === "use_coupon") T.coupons.find(c => c.id === a.p_id).used_at = now();
      if (f === "new_recovery_code" || f === "recover_password") return "ok:ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2";
      if (f === "confirm_coupon") T.coupons.find(c => c.id === a.p_id).confirmed_at = now();
      return "ok";
    },
    async ping() {},
    async upload(b, p, blob) { files[b + "/" + p] = blob; },
    async download(b, p) { return files[b + "/" + p]; },
    async remove(b, p) { delete files[b + "/" + p]; },
  };
}
window.DB = C.url && C.key ? real() : demo();
})();
