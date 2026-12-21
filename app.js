(() => {
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, "0");
const key = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => key(new Date());
const MOODS = ["😣 힘듦", "😕 울적", "😐 보통", "🙂 좋음", "😄 아주 좋음"];
const SKY = [["☀️","맑음"],["⛅","구름 조금"],["☁️","흐림"],["🌧️","비"],["⛈️","천둥"],["🌈","무지개"]];
const GLOOMY = ["☁️","🌧️","⛈️"];
const REACT = { hug: "🤗 안아 주기", cheer: "💪 힘내", snack: "🍪 간식 줄게" };
const KINDS = { wish: "소원", hurt: "서운한 거", thanks: "좋았던·고마운 거", question: "질문", capsule: "편지", birthday: "생일 롤링페이퍼" };
const QUESTIONS = ["올해 우리 집에서 제일 웃겼던 순간은?","오늘 제일 맛있었던 건?","요즘 내가 제일 좋아하는 노래는?","가족이랑 같이 가 보고 싶은 곳은?","오늘 고마웠던 사람은 누구야?","하루 동안 동물이 된다면?","내가 제일 잘하는 것 하나는?","어릴 때(더 어릴 때) 기억나는 장면은?","우리 가족을 색깔로 말하면?","요즘 걱정되는 게 있어?","이번 달에 꼭 해 보고 싶은 일은?","최근에 뿌듯했던 일은?","엄마 아빠에게 배우고 싶은 것은?","비 오는 날 하고 싶은 것은?"];

// 화면 요소 만들기 (글은 항상 textContent 로만 넣어 코드 주입을 막는다)
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e[k] = v; else if (k === "class") e.className = v; else if (k === "value") e.value = v; else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const toast = t => { const b = $("#toast"); b.textContent = t; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => b.hidden = true, 3000); };
const run = fn => async e => { e?.preventDefault?.(); try { await fn(e); } catch (x) { console.error(x); toast("잠시 안 됐어요. 다시 해 주세요."); } };
const btn = (text, fn, cls = "btn") => h("button", { type: "button", class: cls, onclick: run(fn) }, text);
const card = (cls, ...kids) => h("div", { class: "card " + cls }, ...kids);
const head = (a, b) => h("div", { class: "who" }, h("b", {}, a), h("span", {}, b || ""));
const select = (opts, value) => { const s = h("select", {}, opts.map(([v, t]) => h("option", { value: v }, t))); if (value != null) s.value = value; return s; };

// 쓰다 만 글은 다른 곳을 눌러 화면이 다시 그려져도 남겨 둔다
const unsaved = new Map();
function kept(el, key) {
  if (unsaved.has(key)) el.value = unsaved.get(key);
  el.addEventListener("input", () => unsaved.set(key, el.value));
  el.done = () => unsaved.delete(key);
  return el;
}
const go = (t, f) => { tab = t; if (f) filter = f; scrollTo(0, 0); render(); };
const UA = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/i.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(UA);
const installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

let me = null, members = [], tab = "home", draft = null, filter = "all", diaryKey = null, month = today().slice(0, 7), day = today(), pendingKey = null;
const who = id => members.find(m => m.id === id) || { name: "가족", emoji: "👤" };
const tag = id => who(id).emoji + " " + who(id).name;
const others = () => members.filter(m => m.id !== me);
const when = iso => { const d = new Date(iso); return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + d.getHours() + "시"; };

async function shrink(file) {
  let img;
  try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    img = new Image(); img.src = URL.createObjectURL(file);
    try { await img.decode(); } catch (x) { toast("이 사진 형식은 열 수 없어요. 다른 사진을 골라 주세요."); throw x; }
    finally { URL.revokeObjectURL(img.src); }
  }
  let blob;
  for (const [side, q] of [[1600, .8], [1600, .65], [1280, .65], [1024, .6]]) {
    const r = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement("canvas");
    c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("사진")), "image/jpeg", q));
    if (blob.size <= 350000) break;
  }
  return blob;
}
const urls = new Map();
function photo(bucket, path, unlockKey) {
  const img = h("img", { alt: "사진", class: "photo" });
  (async () => {
    if (!urls.has(path)) { let b = await DB.download(bucket, path); if (unlockKey) b = await LOCK.openBlob(unlockKey, b); urls.set(path, URL.createObjectURL(b)); }
    img.src = urls.get(path);
  })().catch(() => img.alt = "사진을 불러오지 못했어요");
  return img;
}

// 공유 사진은 원본과 작은 썸네일(_t) 두 장을 올린다
const thumbPath = p => p.replace(/\.jpg$/, "_t.jpg");
async function uploadShared(file) {
  const path = me + "/" + crypto.randomUUID() + ".jpg", full = await shrink(file);
  await DB.upload("shared", path, full);
  try {
    const img = await createImageBitmap(full), c = document.createElement("canvas"), side = Math.min(img.width, img.height);
    c.width = c.height = 320;
    c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320);
    await DB.upload("shared", thumbPath(path), await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("썸네일")), "image/jpeg", .7)));
  } catch (x) { console.warn(x); } // 썸네일이 없으면 원본을 보여 준다
  return path;
}
const removeShared = async path => { await DB.remove("shared", thumbPath(path)).catch(() => {}); await DB.remove("shared", path); };
function thumb(path) {
  const img = h("img", { alt: "사진", class: "photo" });
  (async () => {
    const k = thumbPath(path);
    if (!urls.has(k)) {
      let b = await DB.download("shared", k).catch(() => null);
      if (!b) b = await DB.download("shared", path);
      urls.set(k, URL.createObjectURL(b));
    }
    img.src = urls.get(k);
  })().catch(() => img.alt = "사진을 불러오지 못했어요");
  return img;
}
// 사진 한 장 크게 보기
function showPhoto(p) {
  const box = h("div", { class: "viewer", role: "dialog" },
    photo("shared", p.photo),
    h("div", {}, h("b", {}, tag(p.author)), " · " + when(p.created_at), p.body !== "📷" ? h("p", {}, p.body) : null),
    h("button", { type: "button", class: "btn", onclick: () => box.remove() }, "닫기"));
  box.onclick = e => { if (e.target === box) box.remove(); };
  document.body.append(box);
}

/* ───── 로그인 ───── */
function loginView(joining) {
  const id = h("input", { name: "username", placeholder: "아이디 (영어·숫자)", autocapitalize: "none", autocomplete: "username" });
  const pw = h("input", { name: "password", type: "password", placeholder: "비밀번호 (8자 이상)", autocomplete: joining ? "new-password" : "current-password" });
  const code = h("input", { placeholder: "우리집 가입코드" });
  const name = h("input", { placeholder: "집에서 부르는 이름", maxlength: 12 });
  const emoji = select(["🌷","🌳","🌱","🐣","🐻","🐰","🦊","🐼"].map(x => [x, x]));
  const birth = h("input", { type: "date", "aria-label": "생일" });
  const msg = h("p", { class: "muted" });
  const role = select([["child","자녀"],["parent","엄마·아빠"]]);
  const enter = async () => {
    if (!/^[a-z0-9._-]{2,20}$/i.test(id.value.trim()) || pw.value.length < 8) return msg.textContent = "아이디는 영어·숫자 2자 이상, 비밀번호는 8자 이상이에요.";
    if (joining && !name.value.trim()) return msg.textContent = "집에서 부르는 이름을 적어 주세요.";
    try { joining ? await DB.signUp(id.value, pw.value) : await DB.signIn(id.value, pw.value); }
    catch { return msg.textContent = "아이디나 비밀번호를 확인해 주세요."; }
    if (joining) {
      const r = await DB.rpc("join_family", { p_code: code.value.trim(), p_name: name.value.trim(), p_emoji: emoji.value, p_birthday: birth.value || null, p_role: role.value });
      if (r === "ok") {
        const k = await DB.rpc("new_recovery_code", { p_password: pw.value }).catch(() => "");
        if (k.startsWith("ok:")) return showKey(k.slice(3), start);
      }
      if (r !== "ok") return msg.textContent = { wait: "여러 번 틀려서 한 시간 뒤에 다시 해 주세요.", name: "같은 이름의 가족이 이미 있어요. 다른 이름을 적어 주세요.", login: "로그인이 안 됐어요. 엄마·아빠에게 알려 주세요." }[r] || "가입코드를 확인해 주세요.";
    }
    await start();
  };
  $("#view").replaceChildren(h("h1", {}, "우리집 일기장"),
    h("form", { class: "card", onsubmit: run(enter) }, id, pw, joining ? [code, name, head("나는"), role, head("내 그림"), emoji, head("생일"), birth] : null, msg,
      h("button", { class: "btn" }, joining ? "가족으로 들어가기" : "들어가기"),
      btn(joining ? "이미 계정이 있어요" : "처음이에요", () => loginView(!joining), "btn ghost"),
      joining ? null : btn("비밀번호를 잊었어요", () => recoverView(), "btn ghost")));
  $("nav").hidden = true;
}

/* ───── 로그인 복구 열쇠 (본인만) ───── */
function showKey(code, done) {
  $("nav").hidden = true;
  $("#view").className = "";
  $("#view").replaceChildren(h("h1", {}, "로그인 복구 열쇠"),
    card("q", h("p", {}, "지금 화면을 캡처하거나 종이에 적어 두세요. 다시 보여 주지 않아요."), h("div", { class: "rkey" }, code),
      h("p", { class: "muted" }, "비밀번호를 잊었을 때 이 열쇠로 내가 직접 바꿔요. 다른 사람에게 보여 주지 마세요. (일기 복구 열쇠와는 다른 열쇠예요)"),
      btn("복사하기", async () => { await navigator.clipboard.writeText(code); toast("복사했어요"); }, "btn ghost"),
      btn("저장했어요", done)));
  scrollTo(0, 0);
}
function recoverView() {
  const id = h("input", { name: "username", placeholder: "내 아이디", autocapitalize: "none", autocomplete: "username" });
  const code = h("input", { placeholder: "로그인 복구 열쇠", autocapitalize: "characters", autocomplete: "off" });
  const pw = h("input", { name: "password", type: "password", placeholder: "새 비밀번호 (8자 이상)", autocomplete: "new-password" });
  const msg = h("p", { class: "muted" }, "복구 열쇠도 없으면 집 관리자에게 부탁해 주세요.");
  $("#view").replaceChildren(h("h1", {}, "비밀번호 새로 만들기"), h("form", { class: "card", onsubmit: run(async () => {
      if (!id.value.trim() || !code.value.trim() || pw.value.length < 8) return msg.textContent = "아이디, 복구 열쇠, 새 비밀번호(8자 이상)를 모두 적어 주세요.";
      let r;
      try { r = await DB.rpc("recover_password", { p_id: id.value, p_code: code.value, p_new: pw.value }); }
      catch { return msg.textContent = "아직 준비 전이거나 인터넷이 끊겼어요."; }
      if (r.startsWith("ok:")) { toast("비밀번호를 바꿨어요. 새 열쇠를 저장해 주세요."); return showKey(r.slice(3), () => loginView(false)); }
      msg.textContent = { wait: "여러 번 틀려서 한 시간 뒤에 다시 해 주세요.", length: "비밀번호가 너무 짧거나 길어요." }[r] || "아이디나 복구 열쇠가 맞지 않아요.";
    }) }, id, code, pw, msg,
    h("button", { class: "btn" }, "바꾸기"),
    btn("돌아가기", () => loginView(false), "btn ghost")));
}

/* ───── 고르기 도구 ───── */
// 여러 명 고르는 칩
function picker(list, chosen = [], allLabel) {
  const set = new Set(chosen);
  // 맨 앞의 '가족 모두'는 아무도 안 고른 상태와 같다
  const all = allLabel ? h("button", { type: "button", class: "chip" + (set.size ? "" : " on") }, allLabel) : null;
  const chips = list.map(m => {
    const c = h("button", { type: "button", class: "chip" + (set.has(m.id) ? " on" : "") }, m.emoji + " " + m.name);
    c.onclick = () => { set.has(m.id) ? set.delete(m.id) : set.add(m.id); c.classList.toggle("on", set.has(m.id)); all?.classList.toggle("on", !set.size); el.onpick?.(); };
    return c;
  });
  if (all) all.onclick = () => { set.clear(); chips.forEach(c => c.classList.remove("on")); all.classList.add("on"); el.onpick?.(); };
  const el = h("div", { class: "row" }, all, chips, others().length ? null : h("span", { class: "muted" }, "가족이 가입하면 여기에 이름이 나와요"));
  el.get = () => [...set];
  return el;
}
// 하나만 고르는 칩
function choice(options, value, onpick) {
  let v = value;
  const el = h("div", { class: "row" }, options.map(([k, t]) => {
    const c = h("button", { type: "button", class: "chip" + (k === v ? " on" : "") }, t);
    c.onclick = () => { v = k; [...el.children].forEach(x => x.classList.toggle("on", x === c)); onpick?.(k); };
    return c;
  }));
  el.get = () => v;
  return el;
}
const scopeText = p => p.mode === "only" ? p.people.map(i => who(i).name).join("·") + "만" : p.mode === "except" ? p.people.map(i => who(i).name).join("·") + " 빼고" : "가족 모두";
const nameList = ids => ids.map(i => who(i).name).join("·");
const won = n => n.toLocaleString("ko-KR") + "원";

/* ───── 가족 공유칸 ───── */
const SUB = [["all","전체"],["wish","소원"],["hurt","서운한 거"],["thanks","고마운 거"],["question","질문"],["errand","부탁"],["money","용돈"],["point","포인트"],["coupon","쿠폰"]];
async function familyView() {
  const top = [h("h1", {}, "가족 공유칸"), h("div", { class: "row" }, SUB.map(([v, t]) => btn(t, () => { filter = v; render(); }, "chip" + (filter === v ? " on" : "")))),
    btn("💌 날짜 정해 편지 쓰기", () => { go("memory"); setTimeout(() => document.getElementById("letter-form")?.scrollIntoView({ block: "start" }), 300); }, "btn ghost")];
  if (filter === "errand") return [...top, ...(await errandView())];
  if (filter === "point") return [...top, ...(await pointView())];
  if (filter === "money") return [...top, ...(await moneyView())];
  if (filter === "coupon") return [...top, ...(await couponView())];
  const [posts, replies, hearts] = await Promise.all([DB.list("posts"), DB.list("replies"), DB.list("hearts")]);
  markSeen("news");
  const kind = ["wish","hurt","question","thanks"].includes(filter) ? filter : "thanks";
  const form = kind === "question" ? questionForm() : postForm(kind);
  const list = posts.filter(p => ["wish","hurt","thanks","question"].includes(p.kind) && (filter === "all" || p.kind === filter)).map(p => postCard(p, replies, hearts));
  return [...top,
    filter === "all" ? h("div", { class: "row" }, [["thanks","고마운 거 쓰기"],["wish","소원 쓰기"],["hurt","서운한 거 쓰기"],["question","질문하기"]].map(([v, t]) => btn(t, () => { filter = v; render(); }, "btn ghost"))) : form,
    list.length ? list : h("p", { class: "muted" }, "아직 글이 없어요. 첫 글을 남겨 보세요.")];
}

function postForm(kind) {
  const old = draft?.kind === kind ? draft : null; draft = null;
  const body = h("textarea", { placeholder: "적어 보세요 (이모지만도 좋아요 😊)", maxlength: 4000, class: "short" });
  if (old) unsaved.set("body:" + kind, old.body);
  kept(body, "body:" + kind);
  const who1 = picker(others(), old?.people);
  const hint = h("div", { class: "muted" });
  const sync = () => {
    const m = mode.get(), names = nameList(who1.get());
    who1.hidden = m === "all";
    hint.textContent = m === "except" && names ? "🔒 " + names + "에게는 이 글이 있는지도 안 보여요" : m === "only" && names ? "🔒 " + names + "에게만 보여요" : "";
  };
  const mode = choice([["all","가족 모두"],["only","받는 사람만"],["except","이 사람 빼고"]], old?.mode || "all", sync);
  who1.onpick = sync; sync();
  const file = kind === "thanks" ? h("input", { type: "file", accept: "image/*", "aria-label": "사진" }) : null;
  const help = kind === "hurt" ? h("div", { class: "help" }, "부드럽게 쓰기 도움", h("div", { class: "row" },
    ["~할 때 조금 속상했어", "내 마음은 ~였어", "다음엔 ~해 주면 좋겠어"].map(t => btn(t, () => { body.value += (body.value ? " " : "") + t; body.dispatchEvent(new Event("input")); body.focus(); }, "chip")))) : null;
  return card("", head("새 글 · " + KINDS[kind], kind === "hurt" ? "하루 뒤 전해져요" : ""), body, help, h("div", { class: "muted" }, "누가 볼 수 있게 할까요?"), mode, who1, hint, file ? h("label", { class: "file" }, "📷 사진 넣기 (안 해도 돼요)", file) : null,
    btn(kind === "hurt" ? "내일 전해지게 넣기" : "올리기", async () => {
      if (!body.value.trim()) return toast("내용을 적어 주세요.");
      const m = mode.get(), people = m === "all" ? [] : who1.get();
      if (m !== "all" && !people.length) return toast("사람을 골라 주세요.");
      let path = null;
      if (file?.files[0]) path = await uploadShared(file.files[0]);
      try { await DB.add("posts", { kind, body: body.value.trim(), mode: m, people, photo: path }); }
      catch (x) { if (path) await removeShared(path).catch(() => {}); throw x; }
      body.done();
      toast(kind === "hurt" ? "넣었어요. 내일 전해져요." : "올렸어요!");
      render();
    }));
}

function questionForm() {
  const body = kept(h("textarea", { placeholder: "궁금한 걸 물어보세요", maxlength: 4000, class: "short" }), "ask");
  const ask = picker(others());
  const except = picker(others()); except.hidden = true;
  const scope = choice([["ask","답할 사람과 나만"],["all","가족 모두"],["except","이 사람 빼고"]], "ask", v => except.hidden = v !== "except");
  return card("", head("새 질문"), body,
    h("div", { class: "row" }, h("span", { class: "muted" }, "질문 예시"), ["엄마는 어릴 때 꿈이 뭐였어?", "이번 주말 뭐 먹고 싶어?", "요즘 제일 재밌는 건?"].map(t => btn(t, () => { body.value = t; body.dispatchEvent(new Event("input")); }, "chip"))),
    h("div", { class: "muted" }, "누구에게 물을까요? (안 고르면 가족 모두)"), ask,
    h("div", { class: "muted" }, "누가 볼 수 있게 할까요?"), scope, except,
    btn("물어보기", async () => {
      if (!body.value.trim()) return toast("질문을 적어 주세요.");
      const askees = ask.get(), v = scope.get();
      let mode = "all", people = [];
      if (v === "ask" && askees.length) { mode = "only"; people = askees; }
      if (v === "except") {
        mode = "except"; people = except.get();
        if (!people.length) return toast("뺄 사람을 골라 주세요.");
        if (people.some(i => askees.includes(i))) return toast("답할 사람은 뺄 수 없어요.");
      }
      await DB.add("posts", { kind: "question", body: body.value.trim(), mode, people, askees });
      body.done(); toast("물어봤어요!"); render();
    }));
}

// 이 질문에 아직 답하지 않은 사람
const waitingFor = (p, replies) => {
  const asked = p.askees.length ? p.askees : members.filter(m => m.id !== p.author && (p.mode === "all" || (p.mode === "only") === p.people.includes(m.id))).map(m => m.id);
  return asked.filter(i => !replies.some(r => r.post_id === p.id && r.author === i));
};

function postCard(p, replies, hearts) {
  const waiting = new Date(p.visible_at) > new Date(), mine = p.author === me, q = p.kind === "question";
  const hs = hearts.filter(x => x.post_id === p.id), liked = hs.some(x => x.member === me);
  const left = q ? waitingFor(p, replies) : [], forMe = left.includes(me);
  const reply = kept(h("input", { placeholder: q ? "답 쓰기" : "답글", maxlength: 1000 }), "reply:" + p.id);
  return card(waiting || forMe ? "wait" : "",
    head(tag(p.author) + " · " + KINDS[p.kind] + (q ? " → " + (p.askees.length ? nameList(p.askees) : "모두") : ""), waiting ? when(p.visible_at) + "에 전해져요" : when(p.created_at)),
    h("div", { class: "muted" }, "보이는 사람: " + scopeText(p)),
    h("div", { class: "body" }, p.body),
    p.photo ? photo("shared", p.photo) : null,
    p.done ? h("span", { class: "stamp" }, "이뤘다!") : null,
    replies.filter(r => r.post_id === p.id).map(r => h("div", { class: "reply" }, h("b", {}, who(r.author).name + " "), r.body)),
    left.length ? h("div", { class: "row" }, h("span", { class: "badge" }, forMe ? "내 답 기다리는 중" : nameList(left) + " 답 기다리는 중")) : null,
    waiting ? null : h("form", { class: "row", onsubmit: run(async () => { if (!reply.value.trim()) return; await DB.add("replies", { post_id: p.id, body: reply.value.trim() }); reply.done(); render(); }) }, reply, h("button", { class: "chip" }, q ? "답하기" : "답글")),
    h("div", { class: "row" },
      waiting ? null : btn("❤️ " + hs.length, async () => { liked ? await DB.del("hearts", { post_id: p.id, member: me }) : await DB.add("hearts", { post_id: p.id }); render(); }, "chip" + (liked ? " on" : "")),
      p.kind === "wish" && !p.done ? btn("이뤘다 도장", async () => { await DB.rpc("grant_wish", { p_id: p.id }); render(); }, "chip") : null,
      // 캘린더는 가족 모두가 보므로, 가족 모두에게 보인 소원만 옮길 수 있다
      p.kind === "wish" && p.mode === "all" ? btn("일정으로", () => { draft = { kind: "event", title: p.body.slice(0, 60) }; tab = "cal"; scrollTo(0, 0); render(); }, "chip") : null,
      mine && waiting ? btn("고치기", async () => { draft = { kind: "hurt", body: p.body, mode: p.mode, people: p.people }; await DB.del("posts", { id: p.id }); filter = "hurt"; toast("고쳐서 다시 넣어 주세요. 하루는 다시 세요."); scrollTo(0, 0); render(); }, "chip") : null,
      mine ? confirmBtn("지우기", async () => { await DB.del("posts", { id: p.id }); if (p.photo) await removeShared(p.photo); render(); }) : null));
}

/* ───── 용돈 요청 (기록만) ───── */
async function moneyView() {
  const rows = await DB.list("allowance");
  const parents = others().filter(m => m.role === "parent");
  const amount = kept(h("input", { type: "number", inputmode: "numeric", min: 1, step: 500, placeholder: "금액(원)" }), "amount");
  const to = choice(parents.map(m => [m.id, m.emoji + " " + m.name]), parents[0]?.id);
  const reason = kept(h("input", { placeholder: "사유 (꼭 써야 보낼 수 있어요)", maxlength: 300 }), "reason");
  const open = h("input", { type: "checkbox", class: "check" });
  const form = who(me).role === "child" && parents.length ? card("", head("새 요청"), amount, to, reason,
    h("div", { class: "row" }, ["친구 생일 선물", "준비물", "시험 잘 봐서"].map(t => btn(t, () => { reason.value = t; reason.dispatchEvent(new Event("input")); }, "chip"))),
    h("label", { class: "muted" }, open, " 가족 모두에게도 보이기 (기본: 나와 그 부모만)"),
    btn("요청 보내기", async () => {
      const n = Math.floor(Number(amount.value));
      if (!(n > 0 && n <= 10000000)) return toast("금액을 확인해 주세요.");
      if (!reason.value.trim()) return toast("사유를 써야 보낼 수 있어요.");
      await DB.add("allowance", { parent: to.get(), amount: n, reason: reason.value.trim(), open: open.checked });
      amount.done(); reason.done(); toast("요청했어요"); render();
    })) : null;
  const pending = rows.filter(r => r.status === "wait").map(r => {
    const note = h("input", { placeholder: "한마디 남기기", maxlength: 300 });
    const part = h("input", { type: "number", inputmode: "numeric", min: 0, max: r.amount, placeholder: "일부 수락 금액" });
    const decide = async status => {
      if (status === "part" && !(Number(part.value) > 0 && Number(part.value) < r.amount)) return toast("일부 금액을 요청보다 작게 적어 주세요.");
      if (r.points && status !== "no") {
        const pay = status === "ok" ? r.amount : Math.floor(Number(part.value));
        if (pay % 100) return toast("포인트 용돈은 100원 단위로 적어 주세요.");
        if (pay / 100 > balanceOf(await pointList() || [], r.child)) return toast("지금 남은 포인트가 모자라요.");
      }
      await DB.rpc("decide_allowance", { p_id: r.id, p_status: status, p_paid: Math.floor(Number(part.value) || 0), p_comment: note.value.trim() }); render();
    };
    return card("wait", head(tag(r.child) + " → " + tag(r.parent), won(r.amount)), h("div", { class: "body" }, "사유: " + r.reason),
      r.parent === me ? [note, part, h("div", { class: "row" }, btn("수락", () => decide("ok")), btn("일부 수락", () => decide("part"), "btn ghost"), btn("거절", () => decide("no"), "btn ghost"))]
        : h("div", { class: "muted" }, "답을 기다리는 중"),
      r.child === me ? confirmBtn("요청 취소", async () => { await DB.del("allowance", { id: r.id }); render(); }) : null);
  });
  const ym = today().slice(0, 7);
  const history = [...new Set(rows.filter(r => r.status !== "wait").map(r => r.child))].map(c => {
    const mine = rows.filter(r => r.child === c && r.status !== "wait");
    const sum = mine.filter(r => key(new Date(r.decided_at)).startsWith(ym)).reduce((a, r) => a + r.paid, 0);
    return card("", head(tag(c) + " · " + +ym.slice(5) + "월 받은 용돈", "합계 " + won(sum)),
      mine.map(r => h("div", { class: "who" }, h("span", {}, key(new Date(r.decided_at)).slice(5).replace("-", "/") + " " + r.reason + (r.comment ? " — “" + r.comment + "”" : "")), h("b", {}, r.status === "no" ? "거절" : won(r.paid) + (r.status === "part" ? " 일부" : " 수락")))));
  });
  return [h("p", { class: "muted" }, "기록만 남겨요. 앱에서 돈이 오가지 않아요."), form, pending, history];
}

/* ───── 칭찬 포인트 (1점 = 100원, 점수는 엄마·아빠만) ───── */
// 서버 준비 전이면 null
const pointList = () => DB.list("points").catch(() => null);
const balanceOf = (pts, child) => pts.reduce((n, p) => n + (p.child === child ? p.delta : 0), 0);
const kids = () => members.filter(m => m.role === "child");
const isParent = () => who(me).role === "parent";
const signed = n => (n > 0 ? "+" : "−") + Math.abs(n);
async function givePoints(child, delta, reason, errand) {
  const got = await DB.rpc("give_points", { p_child: child, p_delta: delta, p_reason: reason, p_errand: errand || null });
  if (got === "zero") toast("지금 0점이라 더 빼지 않아요.");
  else if (got === "given") toast("이미 포인트를 줬어요.");
  else if (got === "no") toast("점수를 넣지 못했어요.");
  else { DB.ping({ point: got }); toast(delta > 0 ? "칭찬 포인트를 줬어요 🌟" : "기록했어요."); return true; }
  return false;
}
// 끝낸 할 일에 부모가 한 번에 점수 주기
const pointChips = r => isParent() && r.done_at && !r.pointed && who(r.taker).role === "child"
  ? [1, 2, 3].map(n => btn("🌟 +" + n, async () => { await givePoints(r.taker, n, r.title.slice(0, 60), r.id); render(); }, "chip")) : [];
// 용돈으로 바꾼 기록은 용돈 요청 쪽 일이라 여기서 고치지 않음
// 서로 선물한 기록도 고치지 않음
const fromAllowance = p => p.allowance_id || p.peer || p.reason === "용돈으로 바꿈";
const pointText = p => p.peer ? "🎁 " + who(p.peer).name + (p.delta > 0 ? "의 선물: " : "에게 선물: ") + p.reason : p.reason;
// 서버 준비 전이면 null
const requestList = () => DB.list("point_requests").catch(() => null);
// 부모가 보는 요청 한 줄: 점수를 고쳐서 승인하거나 거절
function requestRow(r) {
  const n = h("input", { type: "number", inputmode: "numeric", min: 1, max: 100, value: r.points, "aria-label": "줄 점수" });
  const decide = async ok => {
    const v = Math.floor(Number(n.value));
    if (ok && !(v >= 1 && v <= 100)) return toast("점수는 1~100으로 적어 주세요.");
    const got = await DB.rpc("decide_point_request", { p_id: r.id, p_ok: ok, p_points: ok ? v : 0 });
    if (got === "no") toast("이미 처리했거나 처리할 수 없어요.");
    else { if (ok) DB.ping({ point: got }); toast(ok ? "승인했어요 🌟" : "거절했어요."); }
    render();
  };
  return h("div", { class: "request" }, h("div", {}, tag(r.child), " ", h("b", {}, r.reason), " +" + r.points),
    h("div", { class: "row" }, n, btn("승인", () => decide(true), "chip"), btn("거절", () => decide(false), "chip")));
}
function requestCard(reqs) {
  const wait = isParent() ? (reqs || []).filter(r => r.status === "wait") : [];
  return wait.length ? card("sched", h("b", {}, "🙋 포인트 요청"), wait.map(requestRow)) : null;
}
function pointRow(p, edit) {
  const row = h("div", { class: "who point" }, h("span", {}, key(new Date(p.created_at)).slice(5).replace("-", "/") + " " + pointText(p)), h("b", { class: p.delta > 0 ? "plus" : "minus" }, signed(p.delta) + (edit && !fromAllowance(p) ? " ›" : "")));
  if (edit && !fromAllowance(p)) {
    row.setAttribute("role", "button"); row.tabIndex = 0;
    row.onclick = () => pointSheet(p);
    row.onkeydown = ev => { if (ev.key === "Enter") pointSheet(p); };
  }
  return row;
}
const pointRows = (list, edit) => list.length ? list.slice(0, 20).map(p => pointRow(p, edit)) : h("p", { class: "muted" }, "아직 기록이 없어요");
// 부모가 기록을 누르면: 고치기 / 취소
function pointSheet(p) {
  const close = () => box.remove();
  let sign = Math.sign(p.delta);
  const kind = choice([[1, "😊 착한 일 (+)"], [-1, "😢 아쉬운 일 (−)"]], sign, v => sign = v);
  const amount = h("input", { type: "number", inputmode: "numeric", min: 1, max: 100, value: Math.abs(p.delta), "aria-label": "점수" });
  const reason = h("input", { maxlength: 60, value: p.reason, "aria-label": "이유" });
  const send = async (delta, why, ok) => {
    const got = await DB.rpc("change_points", { p_id: p.id, p_delta: delta, p_reason: why });
    if (got === "low") return toast("그러면 점수가 0점 아래로 내려가서 안 돼요.");
    close(); toast(got === "ok" ? ok : "고치지 못했어요."); render();
  };
  const box = h("div", { class: "sheet", role: "dialog" }, h("div", { class: "card" }, h("b", {}, tag(p.child) + " 점수 기록"), kind, amount, reason,
    btn("고쳐서 저장", async () => {
      const n = Math.floor(Number(amount.value));
      if (!(n >= 1 && n <= 100)) return toast("점수는 1~100으로 적어 주세요.");
      if (!reason.value.trim()) return toast("이유를 적어 주세요.");
      await send(sign * n, reason.value.trim(), "고쳤어요.");
    }),
    confirmBtn("이 기록 취소 (지우기)", () => send(null, null, "기록을 취소했어요."), "한 번 더 누르면 취소돼요"),
    btn("닫기", close, "btn ghost")));
  box.onclick = ev => { if (ev.target === box) close(); };
  document.body.append(box);
}
// 첫 화면은 달력 아래 한 줄만. 자세한 것은 포인트 화면에서
function homePoints(pts, reqs) {
  if (!pts) return null;
  const list = isParent() ? kids() : [who(me)];
  if (!list.length) return null;
  const text = list.map(m => { const n = balanceOf(pts, m.id); return (isParent() ? m.name : "내 포인트") + " " + n + "점(" + won(n * 100) + ")"; }).join(" · ");
  const wait = isParent() ? (reqs || []).filter(r => r.status === "wait").length : 0;
  const el = h("div", { class: "card mini" }, h("span", {}, "🌟 " + text), wait ? h("b", {}, "요청 " + wait + "건") : null, h("span", { class: "muted" }, "›"));
  el.setAttribute("role", "button"); el.tabIndex = 0;
  el.onclick = () => go("family", "point");
  el.onkeydown = e => { if (e.key === "Enter") go("family", "point"); };
  return el;
}
let pointKid = null;
async function pointView() {
  const pts = await pointList();
  if (!pts) return [h("p", { class: "muted" }, "아직 준비 전이에요.")];
  const [presets, settings, money] = await Promise.all([DB.list("point_presets"), DB.list("point_settings"), DB.list("allowance")]);
  const share = !!settings[0]?.share;
  const reqs = await requestList();
  return isParent() ? [requestCard(reqs), ...parentPoints(pts, presets, share)] : childPoints(pts, money, share, presets, reqs);
}
function parentPoints(pts, presets, share) {
  if (!kids().length) return [h("p", { class: "muted" }, "자녀가 가입하면 여기서 점수를 줄 수 있어요.")];
  if (!kids().some(m => m.id === pointKid)) pointKid = kids()[0].id;
  let sign = 1;
  const amount = h("input", { type: "number", inputmode: "numeric", min: 1, max: 100, placeholder: "점수" });
  const reason = kept(h("input", { placeholder: "이유 한 줄 (꼭 적어요)", maxlength: 60 }), "point-reason");
  const kind = choice([[1, "😊 착한 일 (+)"], [-1, "😢 아쉬운 일 (−)"]], 1, v => sign = v);
  const quick = h("div", { class: "row" }, presets.map(p => btn(p.label + " " + signed(p.delta), () => {
    sign = Math.sign(p.delta); [...kind.children].forEach((c, i) => c.classList.toggle("on", i === (sign > 0 ? 0 : 1)));
    amount.value = Math.abs(p.delta); reason.value = p.label; reason.dispatchEvent(new Event("input"));
  }, "chip")));
  const label = h("input", { placeholder: "새 버튼 이름", maxlength: 30 }), delta = h("input", { type: "number", min: -100, max: 100, placeholder: "점수 (빼기는 -2)" });
  const open = h("input", { type: "checkbox", class: "check" }); open.checked = share;
  open.onchange = run(async () => { await DB.put("point_settings", { one: 1, share: open.checked }); toast(open.checked ? "이제 아이들끼리 서로 볼 수 있어요." : "이제 자기 것만 보여요."); });
  return [card("", head("점수 주기"), choice(kids().map(m => [m.id, tag(m.id) + " " + balanceOf(pts, m.id) + "점"]), pointKid, v => { pointKid = v; render(); }),
      quick, kind, amount, reason, btn("주기", async () => {
        const n = Math.floor(Number(amount.value));
        if (!(n >= 1 && n <= 100)) return toast("점수는 1~100으로 적어 주세요.");
        if (!reason.value.trim()) return toast("이유를 적어 주세요.");
        if (await givePoints(pointKid, sign * n, reason.value.trim())) reason.done();
        render();
      })),
    card("", head(tag(pointKid) + " 기록", balanceOf(pts, pointKid) + "점 = " + won(balanceOf(pts, pointKid) * 100)), pointRows(pts.filter(p => p.child === pointKid), true), h("p", { class: "muted" }, "기록을 누르면 고치거나 취소할 수 있어요.")),
    card("", head("빠른 버튼 고치기"), presets.map(p => h("div", { class: "who" }, h("span", {}, p.label + " " + signed(p.delta)), confirmBtn("지우기", async () => { await DB.del("point_presets", { id: p.id }); render(); }))),
      label, delta, btn("버튼 추가", async () => {
        const n = Math.floor(Number(delta.value));
        if (!label.value.trim() || !n || Math.abs(n) > 100) return toast("이름과 점수(-100~100)를 적어 주세요.");
        await DB.add("point_presets", { label: label.value.trim(), delta: n }); render();
      }, "btn ghost")),
    card("", head("설정"), h("label", { class: "muted" }, open, " 아이들끼리 서로의 점수·기록 보기 (기본: 안 보임)"))];
}
// 자녀: 부모에게 점수 요청
function askCard(presets, reqs) {
  const reason = kept(h("input", { placeholder: "예: 설거지 했어요", maxlength: 60, "aria-label": "요청 이유" }), "ask-reason");
  const n = h("input", { type: "number", inputmode: "numeric", min: 1, max: 10, placeholder: "점수 (1~10)", "aria-label": "요청 점수" });
  const quick = presets.filter(p => p.delta > 0 && p.delta <= 10).map(p => btn(p.label + " +" + p.delta, () => { reason.value = p.label; n.value = p.delta; reason.dispatchEvent(new Event("input")); }, "chip"));
  const state = { wait: "기다리는 중", ok: "승인 ✅", no: "이번엔 안 됐어요" };
  return card("", head("포인트 요청하기"), h("div", { class: "row" }, quick), reason, n,
    btn("부모님께 요청하기", async () => {
      const v = Math.floor(Number(n.value));
      if (!(v >= 1 && v <= 10)) return toast("한 번에 1~10점까지 요청할 수 있어요.");
      if (!reason.value.trim()) return toast("무엇을 했는지 적어 주세요.");
      await DB.add("point_requests", { points: v, reason: reason.value.trim() });
      const mine = (await DB.list("point_requests")).find(r => r.child === me && r.status === "wait" && !r.notified_at);
      if (mine) DB.ping({ request: mine.id });
      reason.done(); toast("요청했어요 🙋"); render();
    }),
    reqs.filter(r => r.child === me).slice(0, 5).map(r => h("div", { class: "who point" }, h("span", {}, r.reason + " +" + r.points), h("small", {}, state[r.status] + (r.status === "ok" && r.paid !== r.points ? " (" + r.paid + "점)" : "")))));
}
// 자녀끼리: 내 점수에서 떼어 주기
function giftCard(free) {
  const friends = kids().filter(m => m.id !== me);
  if (!friends.length) return null;
  const to = choice(friends.map(m => [m.id, tag(m.id)]), friends[0].id);
  const n = h("input", { type: "number", inputmode: "numeric", min: 1, max: 50, placeholder: "점수 (1~50)", "aria-label": "선물 점수" });
  const reason = kept(h("input", { placeholder: "한마디 (꼭 적어요)", maxlength: 60, "aria-label": "선물 한마디" }), "gift-reason");
  return card("", head("포인트 선물하기", "줄 수 있는 점수 " + Math.max(free, 0) + "점"), to, n, reason,
    btn("🎁 선물하기", async () => {
      const v = Math.floor(Number(n.value));
      if (!(v >= 1 && v <= 50)) return toast("한 번에 1~50점까지 줄 수 있어요.");
      if (v > free) return toast("가진 점수보다 많이는 줄 수 없어요.");
      if (!reason.value.trim()) return toast("한마디를 적어 주세요.");
      const got = await DB.rpc("gift_points", { p_to: to.get(), p_amount: v, p_reason: reason.value.trim() });
      if (got === "low") return toast("가진 점수보다 많이는 줄 수 없어요.");
      if (got === "no") return toast("선물하지 못했어요.");
      DB.ping({ point: got }); reason.done(); toast("선물했어요 🎁"); render();
    }));
}
function childPoints(pts, money, share, presets, reqs) {
  const bal = balanceOf(pts, me), waiting = money.filter(r => r.child === me && r.points && r.status === "wait");
  const free = bal - waiting.reduce((n, r) => n + r.points, 0);
  const parents = others().filter(m => m.role === "parent");
  const amount = h("input", { type: "number", inputmode: "numeric", min: 1, max: Math.max(free, 0), value: free > 0 ? free : "", "aria-label": "바꿀 점수" });
  const to = choice(parents.map(m => [m.id, tag(m.id)]), parents[0]?.id);
  return [card("", h("div", { class: "big" }, "내 포인트 ", h("b", {}, bal + "점"), " = " + won(bal * 100)),
      waiting.map(r => h("p", { class: "muted" }, r.points + "점을 바꿔 달라고 요청했어요. 답을 기다려요.")),
      free > 0 && parents.length ? [h("label", { class: "file" }, "바꿀 점수", amount), to, btn("용돈으로 바꿔 주세요", async () => {
        const n = Math.floor(Number(amount.value));
        if (!(n >= 1 && n <= free)) return toast(free + "점까지 바꿀 수 있어요.");
        await DB.add("allowance", { parent: to.get(), points: n, amount: n * 100, reason: "칭찬 포인트 " + n + "점을 용돈으로", open: false });
        toast("요청했어요 💛"); render();
      })] : h("p", { class: "muted" }, "착한 일을 하면 점수가 쌓여요 🌱"),
      h("p", { class: "muted" }, "기록만 남겨요. 앱에서 돈이 오가지 않아요.")),
    reqs ? askCard(presets, reqs) : null, reqs ? giftCard(free) : null,
    card("", head("내 기록"), pointRows(pts.filter(p => p.child === me))),
    share ? kids().filter(m => m.id !== me).map(m => card("", head(tag(m.id), balanceOf(pts, m.id) + "점"), pointRows(pts.filter(p => p.child === m.id)))) : null];
}

/* ───── 부탁할 일 ───── */
const errandList = async () => {
  const [rows, pts] = await Promise.all([DB.list("errands").catch(() => []), pointList()]);
  for (const r of rows) r.pointed = !pts || pts.some(p => p.errand_id === r.id);
  return rows;
};
const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.created_at.localeCompare(b.created_at);
const overdue = r => !r.done_at && r.due && r.due < today();
const forMe = r => r.author !== me && (r.taker ? r.taker === me : !r.target || r.target === me);
const dueText = r => !r.due ? "" : r.due === today() ? "오늘까지" : md(r.due) + "까지";
async function errandAct(r, act, msg) {
  if (await DB.rpc("errand_act", { p_id: r.id, p_act: act }) !== "ok") toast("이미 바뀐 부탁이에요.");
  else { if (act === "done") DB.ping({ errand: r.id }); toast(msg); }
  render();
}
let editingErrand = null, errandKind = "ask";
// 지우기는 넣은 사람과 엄마·아빠만
const delErrand = r => r.author === me || isParent() ? confirmBtn("지우기", async () => { await DB.del("errands", { id: r.id }); render(); }, "한 번 더") : null;
// 오늘 꼭 할 일: 사람별로, 내 것 먼저. 체크는 지정받은 사람만
function mustRow(r, full) {
  const box = h("input", { type: "checkbox", class: "check", "aria-label": r.title + " 완료" });
  box.checked = !!r.done_at;
  box.disabled = r.target !== me || r.due !== today();
  box.onchange = run(() => errandAct(r, box.checked ? "done" : "undo", box.checked ? (r.author === me ? "잘했어요!" : "잘했어요! 지정한 사람에게 알려요.") : "다시 할 일로 돌렸어요."));
  return h("div", { class: "must" + (r.done_at ? " done" : "") },
    h("div", { class: "mustline" }, h("label", {}, box, h("span", {}, h("b", {}, r.title), r.author === r.target ? null : h("small", {}, "지정: " + who(r.author).name))), delErrand(r)),
    pointChips(r).length ? h("div", { class: "row" }, pointChips(r)) : null,
    full && r.author === me && !r.done_at ? h("div", { class: "row" }, btn("고치기", () => { editingErrand = r.id; unsaved.delete("errand:" + r.id); go("family", "errand"); }, "chip")) : null);
}
const mustByPerson = (rows, full) => [...members].sort((a, b) => (b.id === me) - (a.id === me)).map(m => {
  const list = rows.filter(r => r.target === m.id);
  return list.length ? h("div", { class: "person" }, h("div", { class: "sub" }, tag(m.id) + (m.id === me ? " (나)" : "")), list.map(r => mustRow(r, full))) : null;
});
// 꼭 할 일은 여러 명을 고를 수 있고, 사람마다 따로 생겨 각자 체크
const mustPicker = () => picker([{ id: me, emoji: "🙋", name: "나" }, ...others()], [me]);
const addMust = async (title, people, due) => { for (const target of people) await DB.add("errands", { title, target, due, must: true }); };
const hasMust = (events, k) => !!events.musts?.some(r => r.due === k);
// 달력에서 고른 날의 꼭 할 일: 목록 + 미리 적기 (지난 날은 보기만)
function mustDay(rows, day, full) {
  const list = rows.filter(r => r.due === day);
  const parts = [list.length ? mustByPerson(list, full) : h("p", { class: "muted" }, "꼭 할 일이 없어요")];
  if (day >= today()) {
    const title = kept(h("input", { placeholder: "예: 준비물 챙기기", maxlength: 60, "aria-label": "꼭 할 일" }), "must:" + day);
    const to = mustPicker();
    parts.push(h("div", { class: "mustadd" }, title, to, btn("꼭 할 일 넣기", async () => {
      if (!title.value.trim()) return toast("할 일을 적어 주세요.");
      if (!to.get().length) return toast("누구에게 줄지 골라 주세요.");
      await addMust(title.value.trim(), to.get(), day);
      title.done(); toast(day === today() ? "넣었어요 ✅" : md(day) + "에 첫 화면에 나타나요 ✅"); render();
    }, "btn ghost")));
  }
  return h("div", { class: "mustday" }, parts.flat());
}
function homeMust(rows) {
  const todays = rows.filter(r => r.due === today());
  const late = rows.filter(r => r.due === addDays(today(), -1) && !r.done_at && (r.target === me || r.author === me));
  return h("div", { class: "card sched" },
    h("div", { class: "who" }, h("b", {}, "✅ 오늘 꼭 할 일"), btn("넣기 ›", () => { errandKind = "must"; go("family", "errand"); }, "link")),
    todays.length ? mustByPerson(todays) : h("p", { class: "muted" }, "오늘 꼭 할 일이 없어요"),
    late.length ? h("div", { class: "picked" }, h("div", { class: "sub" }, "어제 못 한 일"), late.map(r => h("div", { class: "must" },
      h("b", {}, r.title), h("small", {}, who(r.target).name + " 할 일"),
      h("div", { class: "row" }, btn("오늘로 넘기기", () => errandAct(r, "carry", "오늘 할 일로 넘겼어요."), "chip"), btn("안 넘기기", () => errandAct(r, "drop", "지웠어요."), "chip"))))) : null);
}
function errandRow(r, full) {
  const mine = r.author === me, doer = r.taker || r.target;
  const actions = [];
  if (!r.done_at && forMe(r)) actions.push(r.taker ? null : btn("할게요", () => errandAct(r, "accept", "맡았어요 👍"), "chip"), btn("다 했어요", () => errandAct(r, "done", "수고했어요! 부탁한 사람에게 알려요."), "chip"));
  if (r.done_at && mine && !r.thanked_at) actions.push(btn("💗 고마워요", () => errandAct(r, "thank", "마음을 전했어요 💗"), "chip"));
  if (full && r.done_at && mine && r.taker) actions.push(btn("🎟️ 쿠폰 선물", () => { draft = { kind: "coupon", to: r.taker, title: (r.title + " 고마워 쿠폰").slice(0, 40) }; go("family", "coupon"); }, "chip"));
  if (full && mine && !r.done_at) actions.push(btn("고치기", () => { editingErrand = r.id; unsaved.delete("errand:" + r.id); scrollTo(0, 0); render(); }, "chip"));
  actions.push(delErrand(r));
  actions.push(...pointChips(r));
  return h("div", { class: "errand" + (r.done_at ? " done" : "") },
    h("div", { class: "who" }, h("b", {}, overdue(r) ? h("i", { class: "dot", "aria-label": "마감 지남" }) : null, r.title), h("span", {}, dueText(r))),
    h("small", {}, who(r.author).name + " → " + (doer ? who(doer).name : "누구든") + (r.done_at ? " · 완료 ✅" + (r.thanked_at ? " · 고마워 💗" : "") : r.taker ? " · 하는 중" : "")),
    actions.some(Boolean) ? h("div", { class: "row" }, actions) : null);
}
function homeErrands(rows) {
  const open = rows.filter(r => !r.done_at);
  const list = [...open.filter(forMe).sort(byDue), ...open.filter(r => r.author === me).sort(byDue)];
  const thanks = rows.filter(r => r.author === me && r.done_at && !r.thanked_at).length;
  return h("div", { class: "card sched" },
    h("div", { class: "who" }, h("b", {}, "🙏 부탁할 일"), btn("부탁하기 ›", () => { errandKind = "ask"; go("family", "errand"); }, "link")),
    list.length ? list.slice(0, 3).map(r => errandRow(r)) : h("p", { class: "muted" }, "기다리는 부탁이 없어요"),
    list.length > 3 ? btn("더 보기 (" + (list.length - 3) + "개 더) ›", () => go("family", "errand"), "chip") : null,
    thanks ? btn("✅ 끝낸 부탁 " + thanks + "개 · 고마워요 하기", () => go("family", "errand"), "chip") : null);
}
async function errandView() {
  const all = await errandList(), rows = all.filter(r => !r.must), musts = all.filter(r => r.must && r.due === today());
  const cur = all.find(r => r.id === editingErrand && r.author === me && !r.done_at) || null;
  if (cur) errandKind = cur.must ? "must" : "ask";
  const k = cur ? "errand:" + cur.id : "errand";
  const title = kept(h("input", { maxlength: 60, value: cur?.title || "" }), k);
  const toAsk = choice([["", "🙌 누구든"], ...others().map(m => [m.id, m.emoji + " " + m.name])], cur && !cur.must ? cur.target || "" : "");
  const toMust = cur?.must ? choice([me, ...others().map(m => m.id)].map(i => [i, i === me ? "🙋 나" : tag(i)]), cur.target) : mustPicker();
  const due = h("input", { type: "date", value: cur && !cur.must ? cur.due || "" : "" });
  const dueLabel = h("label", { class: "file" }, "언제까지 (안 써도 돼요)", due);
  const save = h("button", { type: "button", class: "btn" });
  const sync = () => {
    const must = errandKind === "must";
    toMust.hidden = !must; toAsk.hidden = dueLabel.hidden = must;
    title.placeholder = must ? "예: 수학 숙제" : "예: 분리수거";
    save.textContent = cur ? "고쳐서 저장" : must ? "오늘 할 일 넣기" : "부탁하기";
  };
  const kind = cur ? null : choice([["must", "✅ 오늘 꼭"], ["ask", "🙏 기한 있는 부탁"]], errandKind, v => { errandKind = v; sync(); });
  sync();
  save.onclick = run(async () => {
    if (!title.value.trim()) return toast("할 일을 적어 주세요.");
    const must = errandKind === "must";
    const row = { title: title.value.trim(), target: must ? toMust.get() : toAsk.get() || null, due: must ? (cur ? cur.due : today()) : due.value || null };
    if (must && !row.target.length) return toast("누구에게 줄지 골라 주세요.");
    cur ? await DB.edit("errands", cur.id, row) : must ? await addMust(row.title, row.target, row.due) : await DB.add("errands", { ...row, must });
    title.done(); editingErrand = null; toast(cur ? "고쳤어요." : must ? "넣었어요 ✅" : "부탁했어요 🙏"); render();
  });
  const form = card("", head(cur ? "고치기" : "할 일 넣기"), kind, title, h("div", { class: "muted" }, "누구에게?"), toMust, toAsk, dueLabel, save,
    cur ? btn("그만두기", () => { editingErrand = null; title.done(); render(); }, "btn ghost") : null);
  const open = rows.filter(r => !r.done_at).sort(byDue), done = rows.filter(r => r.done_at).slice(0, 10);
  return [form,
    musts.length ? card("", head("오늘 꼭 할 일"), mustByPerson(musts, true)) : null,
    card("", head("기다리는 부탁"), open.length ? open.map(r => errandRow(r, true)) : h("p", { class: "muted" }, "없어요")),
    done.length ? card("", head("끝낸 부탁"), done.map(r => errandRow(r, true))) : null];
}

/* ───── 소원 쿠폰 ───── */
async function couponView() {
  const coupons = await DB.list("coupons");
  const old = draft?.kind === "coupon" ? draft : null; draft = null;
  const cTo = select(others().map(m => [m.id, m.emoji + " " + m.name]), old?.to), cTitle = h("input", { placeholder: "예: 설거지 면제권", maxlength: 40, value: old?.title || "" });
  return [card("", head("소원 쿠폰 선물하기"), cTo, cTitle, btn("선물하기", async () => { if (!cTitle.value.trim() || !cTo.value) return; await DB.add("coupons", { to_member: cTo.value, title: cTitle.value.trim() }); toast("선물했어요 🎟️"); render(); })),
    coupons.filter(c => c.to_member === me || c.from_member === me).map(c => card("",
      head("🎟️ " + c.title, who(c.from_member).name + " → " + who(c.to_member).name),
      c.confirmed_at ? h("span", { class: "stamp" }, "사용 완료")
        : c.used_at ? (c.from_member === me ? btn("썼다는 거 확인", async () => { await DB.rpc("confirm_coupon", { p_id: c.id }); render(); }) : h("span", { class: "muted" }, "준 사람의 확인을 기다려요"))
        : (c.to_member === me ? btn("지금 쓰기", async () => { await DB.rpc("use_coupon", { p_id: c.id }); render(); }) : h("span", { class: "muted" }, "아직 안 썼어요"))))];
}
// 한 번 더 눌러야 지워지는 버튼
function confirmBtn(text, fn, sure = "한 번 더 누르면 지워요") {
  const b = h("button", { type: "button", class: "chip" }, text);
  b.onclick = run(async () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = sure; return; } await fn(); });
  return b;
}

/* ───── 캘린더 ───── */
const COLORS = ["#d0587e","#3f7f55","#3c78c2","#d08a1e","#8a63b8","#c0573c"];
const color = id => COLORS[Math.max(0, members.findIndex(m => m.id === id)) % COLORS.length];
const addDays = (k, n) => { const [y, m, d] = k.split("-").map(Number); return key(new Date(y, m - 1, d + n)); };
// 일정과 루틴 예외를 함께 읽는다
async function schedule() {
  const [events, ex] = await Promise.all([DB.list("events"), DB.list("event_exceptions").catch(() => [])]);
  for (const e of events) e.ex = new Map(ex.filter(x => x.event_id === e.id).map(x => [x.day, x]));
  const rows = await errandList(), due = rows.filter(r => !r.must && r.due && !r.done_at);
  const all = events.concat(due.map(r => ({ title: "🙏 " + r.title, day: r.due, at: null, people: r.taker || r.target ? [r.taker || r.target] : [], errand: true })));
  all.musts = rows.filter(r => r.must);
  return all;
}
const DOW = "일월화수목금토";
const dowOf = k => new Date(k + "T00:00").getDay();
const daysOf = e => e.days?.length ? [...e.days].sort() : [dowOf(e.day)];
const occurs = (e, k) => e.weekly ? e.day <= k && (!e.until || k <= e.until) && daysOf(e).includes(dowOf(k)) : e.day === k;
const md = k => +k.slice(5, 7) + "월 " + +k.slice(8) + "일";
const hm = t => t ? t.slice(0, 5) : "";
const canEdit = e => e.author === me || who(me).role === "parent";
const dot = e => e.people.length ? color(e.people[0]) : "#2b6c8f";
// 그 날의 일정 (루틴·예외·생일 포함)
function onDay(events, k) {
  const list = events.filter(e => occurs(e, k)).map(e => {
    const x = e.weekly && e.ex?.get(k);
    if (!x) return { ...e, on: k };
    return { ...e, on: k, base: e, changed: true, skip: x.skip, at: x.skip ? e.at : x.at, end_at: x.skip ? e.end_at : x.end_at };
  });
  for (const m of members) if (m.birthday && m.birthday.slice(5) === k.slice(5)) list.push({ title: "🎂 " + m.name + " 생일", people: [m.id], at: null, birthday: true });
  return list.sort((a, b) => (a.at || "").localeCompare(b.at || ""));
}
const going = list => list.filter(e => !e.skip);
function eventRow(e, label) {
  const row = h("div", { class: "ev" + (e.skip ? " skip" : "") }, h("i", { style: "background:" + dot(e) }),
    h("span", {}, label || hm(e.at) || "종일", !label && e.end_at ? h("small", {}, "~" + hm(e.end_at)) : null),
    h("span", {}, h("b", {}, e.title), h("small", {}, (e.people.length ? nameList(e.people) : e.errand ? "누구든" : "가족 모두") + (e.weekly ? " 🔁" : "")),
      e.changed ? h("em", {}, e.skip ? "예외 · 이번엔 쉼" : "예외 · 시간 바꿈") : null));
  if (e.id || e.errand) {
    const open = () => e.errand ? go("family", "errand") : eventSheet(e);
    row.setAttribute("role", "button"); row.tabIndex = 0;
    row.onclick = ev => { ev.stopPropagation(); open(); };
    row.onkeydown = ev => { if (ev.key === "Enter") open(); };
  }
  return row;
}
let editing = null;
// 일정·루틴을 누르면 열리는 창
function eventSheet(e) {
  const close = () => box.remove();
  const done = msg => { close(); toast(msg); render(); };
  const body = [h("b", {}, e.title),
    h("p", { class: "muted" }, (e.weekly ? "매주 " + daysOf(e).map(d => DOW[d]).join("·") : md(e.day)) + ((e.base || e).at ? " " + hm((e.base || e).at) + ((e.base || e).end_at ? "~" + hm((e.base || e).end_at) : "") : "") + " · " + (e.people.length ? nameList(e.people) : "가족 모두")),
    e.weekly ? h("p", { class: "muted" }, md(e.day) + "부터" + (e.until ? " " + md(e.until) + "까지" : "")) : null];
  if (!canEdit(e)) body.push(h("p", { class: "muted" }, "고치기·지우기는 등록한 사람과 엄마·아빠만 할 수 있어요."));
  else {
    if (e.weekly) {
      const date = h("input", { type: "date", value: e.on, "aria-label": "예외 날짜" });
      const from = h("input", { type: "time", value: hm(e.at), "aria-label": "바꿀 시작 시간" }), to = h("input", { type: "time", value: hm(e.end_at), "aria-label": "바꿀 끝 시간" });
      const save = async (skip) => {
        if (!date.value || !occurs(e, date.value)) return toast("그날은 이 루틴이 없는 날이에요.");
        if (!skip && !from.value) return toast("바꿀 시간을 적어 주세요.");
        if (!skip && to.value && to.value <= from.value) return toast("끝 시간이 시작보다 늦어야 해요.");
        await DB.put("event_exceptions", { event_id: e.id, day: date.value, skip, at: skip ? null : from.value, end_at: skip ? null : to.value || null });
        done(md(date.value) + " 예외를 넣었어요.");
      };
      const list = [...(e.ex?.values() || [])].filter(x => x.day >= today()).sort((a, b) => a.day.localeCompare(b.day));
      body.push(h("div", { class: "help" }, h("b", {}, "이 날만 다르게"), date, h("div", { class: "row" }, from, to),
        h("div", { class: "row" }, btn("그날만 쉼", () => save(true), "chip"), btn("시간 바꿈 저장", () => save(false), "chip"))),
        ...list.map(x => h("div", { class: "who" }, h("span", {}, md(x.day) + " " + (x.skip ? "쉼" : hm(x.at) + "로 바꿈")), btn("예외 없애기", async () => { await DB.del("event_exceptions", { event_id: e.id, day: x.day }); done("예외를 없앴어요."); }, "chip"))));
    }
    body.push(h("div", { class: "row" }, btn(e.weekly ? "루틴 고치기" : "고치기", () => { close(); editing = e.id; unsaved.delete("ev:" + e.id); go("cal"); setTimeout(() => document.getElementById("ev-form")?.scrollIntoView({ block: "start" }), 300); }, "chip"),
      e.weekly && e.on && !e.skip ? btn(md(e.on) + " 그날만 지우기", async () => { await DB.put("event_exceptions", { event_id: e.id, day: e.on, skip: true, at: null, end_at: null }); done(md(e.on) + " 하루만 지웠어요."); }, "chip") : null,
      confirmBtn(e.weekly ? "루틴 전체 지우기" : "지우기", async () => { await DB.del("events", { id: e.id }); done("지웠어요."); }, e.weekly ? "모든 주가 지워져요. 한 번 더" : undefined)));
  }
  const box = h("div", { class: "sheet", role: "dialog" }, h("div", { class: "card" }, body, btn("닫기", close, "btn ghost")));
  box.onclick = ev => { if (ev.target === box) close(); };
  document.body.append(box);
}
let calMonth = today().slice(0, 7), calDay = today();
function monthGrid(events, ym, selected, onpick) {
  const [y, m] = ym.split("-").map(Number);
  const grid = h("div", { class: "cal" }, [...DOW].map(w => h("small", {}, w)));
  for (let i = new Date(y, m - 1, 1).getDay(); i > 0; i--) grid.append(h("span"));
  for (let n = 1; n <= new Date(y, m, 0).getDate(); n++) {
    const k = ym + "-" + pad(n);
    const b = btn(String(n), () => onpick(k), "d" + (k === selected ? " on" : ""));
    b.append(h("u", {}, going(onDay(events, k)).slice(0, 4).map(e => h("s", { style: "background:" + dot(e) }))));
    if (hasMust(events, k)) { b.append(h("em", { class: "mk", "aria-label": "꼭 할 일 있음" }, "✓")); b.classList.add("has-must"); }
    grid.append(b);
  }
  return grid;
}
function eventForm(events, old) {
  const cur = events.find(e => e.id === editing && canEdit(e)) || null;
  const k = cur ? "ev:" + cur.id : "ev";
  if (old) unsaved.set("ev", old.title);
  const title = kept(h("input", { placeholder: "예: 수영 학원", maxlength: 60, value: cur?.title || "" }), k);
  const picked = new Set(cur?.weekly ? daysOf(cur) : []);
  const dayRow = h("div", { class: "row days" }, [1,2,3,4,5,6,0].map(d => {
    const c = h("button", { type: "button", class: "chip" + (picked.has(d) ? " on" : "") }, DOW[d]);
    c.onclick = () => { picked.has(d) ? picked.delete(d) : picked.add(d); c.classList.toggle("on", picked.has(d)); };
    return c;
  }));
  const date = h("input", { type: "date", value: cur?.day || calDay }), until = h("input", { type: "date", value: cur?.until || "" });
  const from = h("input", { type: "time", value: hm(cur?.at), "aria-label": "시작 시간" }), to = h("input", { type: "time", value: hm(cur?.end_at), "aria-label": "끝 시간" });
  const people = picker(members, cur?.people || [], "👨‍👩‍👧‍👦 가족 모두");
  const dayLabel = h("span", {}), weeklyOnly = [dayRow];
  const untilLabel = h("label", { class: "file" }, "끝나는 날 (안 써도 돼요)", until);
  const sync = () => { const w = kind.get() === "weekly"; dayRow.hidden = untilLabel.hidden = !w; dayLabel.textContent = w ? "시작하는 날" : "날짜"; };
  const kind = choice([["once","한 번"],["weekly","매주 반복 (루틴)"]], cur?.weekly ? "weekly" : "once", () => sync());
  sync();
  return h("div", { id: "ev-form" }, card("", head(cur ? "일정 고치기" : old ? "소원을 일정으로" : "일정·루틴 넣기"), kind, title, weeklyOnly,
    h("label", { class: "file" }, dayLabel, date), untilLabel,
    h("div", { class: "row times" }, from, h("span", {}, "~"), to), h("div", { class: "muted" }, "누구 일정?"), people,
    btn(cur ? "고쳐서 저장" : "넣기", async () => {
      const weekly = kind.get() === "weekly";
      if (!title.value.trim() || !date.value) return toast("내용과 날짜를 적어 주세요.");
      if (weekly && !picked.size) return toast("요일을 골라 주세요.");
      if (weekly && until.value && until.value < date.value) return toast("끝나는 날이 시작보다 빨라요.");
      if (to.value && (!from.value || to.value <= from.value)) return toast("끝 시간이 시작보다 늦어야 해요.");
      const row = { title: title.value.trim(), day: date.value, at: from.value || null, end_at: to.value || null, people: people.get(), weekly, days: weekly ? [...picked].sort() : null, until: weekly && until.value || null };
      cur ? await DB.edit("events", cur.id, row) : await DB.add("events", row);
      title.done(); editing = null; calDay = date.value; calMonth = date.value.slice(0, 7); toast(cur ? "고쳤어요." : "넣었어요. 가족 모두에게 보여요."); render();
    }),
    cur ? btn("그만두기", () => { editing = null; title.done(); render(); }, "btn ghost") : null));
}
// 이번 주 일정·루틴 표: 월~금 5칸 + 같은 주 토·일 한 줄. 주말에 열면 다음 주를 보여 줌
function weekTable(events) {
  const t = today(), off = dowOf(t) === 0 || dowOf(t) === 6, thisMon = addDays(t, -((dowOf(t) + 6) % 7));
  const mon = off ? addDays(thisMon, 7) : thisMon;
  const days = [0, 1, 2, 3, 4].map(i => addDays(mon, i));
  const weekend = [5, 6].map(i => addDays(mon, i));
  const short = k => +k.slice(5, 7) + "/" + +k.slice(8);
  const list = k => onDay(events, k).filter(e => !e.errand);
  const item = (e, k, inline) => {
    const time = (inline ? DOW[dowOf(k)] + " " : "") + (hm(e.at) || "종일"), names = e.people.length ? nameList(e.people) : "모두";
    const el = e.id ? btn("", () => eventSheet(e), "item") : h("div", { class: "item" });
    if (e.skip) el.classList.add("skip");
    el.style.borderTopColor = dot(e);
    el.setAttribute("aria-label", md(k) + " " + time + " " + e.title + " · " + names + (e.weekly ? " 루틴" : ""));
    el.append(h("small", {}, time + (e.weekly ? " 🔁" : "")), h("b", {}, e.title), h("small", {}, names));
    return el;
  };
  const ends = weekend.flatMap(k => list(k).map(e => item(e, k, true)));
  return card("", head("📅 이번 주 일정·루틴", short(days[0]) + "~" + short(days[4])),
    h("div", { class: "rt" }, days.map(k => h("div", { class: "col" + (k === t ? " now" : "") }, h("strong", {}, DOW[dowOf(k)], h("small", {}, String(+k.slice(8)))), list(k).map(e => item(e, k))))),
    h("div", { class: "rtend" }, h("strong", {}, "주말 " + weekend.map(short).join("·")), ends.length ? ends : h("span", { class: "muted" }, "일정이 없어요")));
}

async function calendarView() {
  const events = await schedule();
  const old = draft?.kind === "event" ? draft : null; draft = null;
  const [y, m] = calMonth.split("-").map(Number);
  const move = n => { calMonth = key(new Date(y, m - 1 + n, 1)).slice(0, 7); calDay = calMonth === today().slice(0, 7) ? today() : calMonth + "-01"; render(); };
  const dayList = onDay(events, calDay);
  const soon = members.filter(x => x.id !== me && x.birthday).map(x => { let k = today().slice(0, 4) + x.birthday.slice(4); if (k < today()) k = +k.slice(0, 4) + 1 + k.slice(4); return [k, x]; }).filter(([k]) => k <= addDays(today(), 30));
  return [h("h1", {}, "가족 캘린더"),
    h("div", { class: "row" }, members.map(x => h("span", { class: "legend", style: "color:" + color(x.id) }, "● " + x.name))),
    card("", h("div", { class: "who" }, btn("‹", () => move(-1), "chip"), h("b", {}, y + "년 " + m + "월"), btn("›", () => move(1), "chip")), monthGrid(events, calMonth, calDay, k => { calDay = k; render(); })),
    weekTable(events),
    card("", head(md(calDay) + " (" + DOW[dowOf(calDay)] + ")"), dayList.map(e => eventRow(e)), dayList.length ? h("p", { class: "muted" }, "일정을 누르면 고치거나 그날만 바꿀 수 있어요.") : h("div", { class: "muted" }, "일정이 없어요"), btn("＋ 이날 일정 추가", () => addEvent(calDay), "btn ghost")),
    card("", head(md(calDay) + " ✅ 꼭 할 일"), mustDay(events.musts, calDay, true)),
    eventForm(events, old),
    soon.map(([k, x]) => card("wait", h("div", {}, "🎂 " + md(k) + " " + x.name + " 생일"), btn("롤링페이퍼 쓰기", () => { tab = "memory"; draft = { kind: "birthday", target: x.id }; scrollTo(0, 0); render(); }, "btn ghost"))),
    pushButton()];
}

// 고른 날로 일정 입력 화면 열기
function addEvent(day) {
  editing = null; unsaved.delete("ev"); calDay = day; calMonth = day.slice(0, 7); go("cal");
  setTimeout(() => document.getElementById("ev-form")?.scrollIntoView({ block: "start" }), 300);
}
// 일정 알림 켜기 (아이폰은 홈 화면에 설치한 앱에서만 된다)
function pushButton() {
  if (DB.demo) return h("p", { class: "muted" }, "알림: 서버를 연결한 뒤 켤 수 있어요 (전날 저녁·당일 아침)");
  if (!("PushManager" in window) || !("serviceWorker" in navigator)) return h("p", { class: "muted" }, isIOS ? "여기서는 알림을 켤 수 없어요. 사파리로 열고 '홈 화면에 추가'한 뒤, 그 아이콘으로 들어와서 켜 주세요." : "여기서는 알림을 켤 수 없어요. 크롬이나 삼성 인터넷으로 열어서 켜 주세요.");
  return btn("이 기기에서 일정 알림 켜기", async () => { await enablePush(); }, "btn ghost");
}
async function enablePush() {
  const pub = await DB.rpc("push_public_key");
  if (!pub) return toast("알림 서버가 아직 준비 전이에요.");
  if ((await Notification.requestPermission()) !== "granted") return toast("알림이 허용되지 않았어요. 기기 설정에서 이 앱의 알림을 켜 주세요.");
  const reg = await navigator.serviceWorker.ready;
  const raw = Uint8Array.from(atob(pub.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
  await DB.put("push_subs", { endpoint: sub.endpoint, member: me, sub: sub.toJSON() });
  toast("알림을 켰어요");
  render();
}
// 첫 화면 위쪽 알림 안내: 아직 안 켠 기기에서만 보인다 (아이폰 사파리는 홈 화면 추가 안내가 먼저)
async function notifyBar() {
  if (DB.demo || inApp || !("PushManager" in window) || !("serviceWorker" in navigator)) return null;
  try { if (Notification.permission === "granted" && await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) return null; } catch { return null; }
  return h("div", { class: "install" }, btn("🔔 일정 알림 켜기", () => enablePush(), "btn"),
    h("p", { class: "muted" }, "전날 저녁·당일 아침에 일정을, 채팅·부탁이 오면 알려 줘요"));
}

/* ───── 홈 (한눈에 보는 요약판) ───── */
const TALK = ["thanks","wish","hurt","question"];
const clip = (t, n) => t.length > n ? t.slice(0, n) + "…" : t;
const seenAt = k => { try { return localStorage.getItem("seen:" + me + ":" + k) || ""; } catch { return ""; } };
const markSeen = k => { try { localStorage.setItem("seen:" + me + ":" + k, new Date().toISOString()); } catch {} };
const arrived = p => new Date(p.visible_at) <= new Date();
// 요약 카드: 어디를 눌러도 전체 화면이 열린다
function tile(title, cls, isNew, open, ...kids) {
  const el = h("div", { class: "card tile " + cls, role: "button", tabindex: "0" },
    h("div", { class: "who" }, h("b", {}, title, isNew ? h("i", { class: "dot", "aria-label": "새 글" }) : null), h("span", {}, "더 보기 ›")), ...kids);
  el.onclick = open;
  el.onkeydown = e => { if (e.key === "Enter" && e.target === el) open(); };
  return el;
}
const newer = (rows, k, mine) => rows.some(r => r[mine] !== me && (r.visible_at || r.created_at) > seenAt(k));
const todayQuestion = () => QUESTIONS[Math.floor(Date.parse(today()) / 864e5) % QUESTIONS.length];

async function homeView() {
  const t = today();
  const errands = await errandList(), points = await pointList(), requests = await requestList();
  const [events, ws, ans, count, posts, replies, money, coupons] = await Promise.all([schedule(), DB.list("weather", { day: t }), DB.list("answers", { day: t }), DB.rpc("answer_count", { p_day: t }), DB.list("posts"), DB.list("replies"), DB.list("allowance"), DB.list("coupons")]);
  const photos = posts.filter(p => p.photo && arrived(p));
  const album = tile("📸 최근 공유 앨범", "album", newer(photos, "album", "author"), () => go("album"),
    photos.length ? h("div", { class: "strip" }, photos.slice(0, 4).map(p => h("button", { type: "button", "aria-label": who(p.author).name + " 사진 크게 보기", onclick: e => { e.stopPropagation(); showPhoto(p); } }, thumb(p.photo), h("span", {}, who(p.author).name))))
      : h("button", { type: "button", class: "btn", onclick: e => { e.stopPropagation(); go("album"); } }, "📷 첫 사진 올리기"));

  const pending = await DB.rpc("pending_letters").catch(() => []);
  const opened = posts.filter(p => p.kind === "capsule" && p.target === me && arrived(p) && p.visible_at > seenAt("letter") && Date.now() - Date.parse(p.visible_at) < 3 * 864e5);
  const note = (text) => { const c = card("wait", h("div", {}, text)); c.onclick = () => go("memory"); c.setAttribute("role", "button"); c.tabIndex = 0; return c; };
  const letters = [opened.length ? note("💌 편지가 열렸어요! 눌러서 읽기") : null, (Array.isArray(pending) ? pending : []).slice(0, 2).map(l => note("💌 " + md(l.open_day) + "에 열리는 편지가 있어요 🔒"))];

  // 오늘·내일 일정 + 오늘 루틴 한 줄(내일 루틴·그날만 쉬는 루틴은 뺌). 오늘 부탁한 일은 아래 부탁 칸에 있어서 뺌
  const soon = [0, 1].flatMap(i => onDay(events, addDays(t, i)).filter(e => !e.weekly && (i || !e.errand)).map(e => eventRow(e, i ? "내일" : "오늘")));
  const daily = going(onDay(events, t)).filter(e => e.weekly).map(e => (e.at ? hm(e.at) + " " : "") + e.title);
  const routine = daily.length ? h("p", { class: "muted routine" }, "오늘 루틴 " + daily.join(" · ")) : null;
  let plan;
  if (soon.length || routine) plan = tile("📅 오늘·내일 일정", "", false, () => go("cal"), soon.slice(0, 2), soon.length > 2 ? h("p", { class: "muted" }, "그 밖에 " + (soon.length - 2) + "개") : null, routine);
  else {
    plan = h("div", { class: "card mini" }, h("span", { class: "muted" }, "📅 오늘·내일 일정 없음"), h("span", { class: "muted" }, "›"));
    plan.setAttribute("role", "button"); plan.tabIndex = 0;
    plan.onclick = () => go("cal");
    plan.onkeydown = e => { if (e.key === "Enter") go("cal"); };
  }

  const talk = posts.filter(p => TALK.includes(p.kind) && arrived(p));
  const asks = talk.filter(p => p.kind === "question" && p.author !== me && waitingFor(p, replies).includes(me)).length;
  const confirm = coupons.filter(c => c.from_member === me && c.used_at && !c.confirmed_at).length;
  const news = tile("💌 새 소식", "", newer(talk, "news", "author") || newer(replies, "news", "author"), () => go("family", "all"),
    talk.length ? talk.slice(0, 2).map(p => h("div", { class: "line" }, h("b", {}, tag(p.author)), h("span", {}, clip(p.body, 40)))) : h("p", { class: "muted" }, "아직 소식이 없어요"),
    asks || confirm ? h("div", { class: "row" }, asks ? h("span", { class: "badge" }, "내 답 기다리는 질문 " + asks) : null,
      confirm ? h("span", { class: "badge", role: "button", onclick: e => { e.stopPropagation(); go("family", "coupon"); } }, "🎟️ 쿠폰 확인 " + confirm) : null) : null);

  const answered = ans.some(a => a.member === me);
  const question = tile("❓ 오늘의 질문", "q half", !answered && count > 0, () => go("question"),
    h("div", {}, todayQuestion()), h("p", { class: "muted" }, count + "명 답함 · " + (answered ? "답을 볼 수 있어요" : "답하면 열려요")));

  const weather = tile("🌤️ 마음 날씨", "half", false, () => go("weather"),
    h("div", { class: "faces" }, members.map(m => h("span", { class: m.id === me ? "mine" : "" }, h("b", {}, m.emoji, h("i", {}, ws.find(w => w.member === m.id)?.icon || (m.id === me ? "➕" : "·"))), m.name))),
    ws.some(w => w.member === me) ? null : h("p", { class: "muted" }, "눌러서 내 날씨 고르기"));

  const wait = money.filter(r => r.status === "wait" && (r.parent === me || r.child === me));
  const allowance = tile("💸 용돈 요청", "half", wait.some(r => r.parent === me), () => go("family", "money"),
    wait.length ? [h("div", {}, h("b", {}, who(wait[0].child).name + " " + won(wait[0].amount))), h("p", { class: "muted" }, clip(wait[0].reason, 18)), h("p", { class: "muted" }, wait[0].parent === me ? "눌러서 답하기" : "답을 기다려요")]
      : h("p", { class: "muted" }, "기다리는 요청이 없어요"));

  const mmdd = t.slice(5), past = posts.find(p => p.photo && arrived(p) && key(new Date(p.created_at)).slice(5) === mmdd && key(new Date(p.created_at)) < t);
  const next = members.filter(m => m.birthday).map(m => { let k = t.slice(0, 4) + m.birthday.slice(4); if (k < t) k = +t.slice(0, 4) + 1 + k.slice(4); return [k, m]; }).sort((a, b) => a[0].localeCompare(b[0]))[0];
  const dday = next ? Math.round((Date.parse(next[0]) - Date.parse(t)) / 864e5) : 0;
  const memory = tile("🎂 추억·생일", "half", false, () => go("memory"),
    past ? h("div", { class: "line" }, h("b", {}, "예전 오늘"), h("span", {}, clip(past.body, 14))) : null,
    next ? h("div", {}, next[1].name + " 생일 ", h("b", { class: "d" }, dday ? "D-" + dday : "오늘! 🎉")) : h("p", { class: "muted" }, "타임캡슐·롤링페이퍼"));

  return [h("div", { class: "top" }, h("h1", {}, "우리 가족"), btn("✏️ 남기기", () => go("family", "thanks"), "btn")),
    installBar(), await notifyBar(), letters, album, homeMust(errands.filter(r => r.must)), plan, homePoints(points, requests), homeErrands(errands.filter(r => !r.must)), news, h("div", { class: "halves" }, question, weather, allowance, memory)];
}

const back = title => h("div", { class: "top" }, btn("‹ 홈", () => go("home"), "chip"), h("h1", {}, title));

/* ───── 공유 앨범 ───── */
let albumBy = "date";
async function albumView() {
  const [posts, replies, hearts] = await Promise.all([DB.list("posts"), DB.list("replies"), DB.list("hearts")]);
  const photos = posts.filter(p => p.photo && arrived(p));
  markSeen("album");
  const file = h("input", { type: "file", accept: "image/*" }), caption = kept(h("input", { placeholder: "한마디 (안 써도 돼요)", maxlength: 200 }), "caption");
  const add = card("", head("📷 사진 올리기"), h("label", { class: "file" }, "사진 고르기", file), caption,
    btn("올리기 (가족 모두에게)", async () => {
      if (!file.files[0]) return toast("사진을 골라 주세요.");
      toast("올리는 중이에요…");
      const path = await uploadShared(file.files[0]);
      try { await DB.add("posts", { kind: "thanks", body: caption.value.trim() || "📷", mode: "all", people: [], photo: path }); }
      catch (x) { await removeShared(path).catch(() => {}); throw x; }
      caption.done(); toast("올렸어요!"); render();
    }));
  const one = p => {
    const hs = hearts.filter(x => x.post_id === p.id), liked = hs.some(x => x.member === me);
    const note = kept(h("input", { placeholder: "한 줄 댓글", maxlength: 200 }), "reply:" + p.id);
    return card("", head(tag(p.author), when(p.created_at)), p.mode !== "all" ? h("div", { class: "muted" }, "🔒 보이는 사람: " + scopeText(p)) : null, photo("shared", p.photo),
      p.body !== "📷" ? h("div", { class: "body" }, p.body) : null,
      replies.filter(r => r.post_id === p.id).map(r => h("div", { class: "reply" }, h("b", {}, who(r.author).name + " "), r.body)),
      h("form", { class: "row", onsubmit: run(async () => { if (!note.value.trim()) return; await DB.add("replies", { post_id: p.id, body: note.value.trim() }); note.done(); render(); }) }, note, h("button", { class: "chip" }, "댓글")),
      h("div", { class: "row" }, btn("❤️ " + hs.length, async () => { liked ? await DB.del("hearts", { post_id: p.id, member: me }) : await DB.add("hearts", { post_id: p.id }); render(); }, "chip" + (liked ? " on" : "")),
        p.author === me ? confirmBtn("지우기", async () => { await DB.del("posts", { id: p.id }); await removeShared(p.photo); render(); }) : null));
  };
  const groups = new Map();
  for (const p of photos) { const g = albumBy === "date" ? new Date(p.created_at).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }) : tag(p.author); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  return [back("공유 앨범"), add,
    h("div", { class: "row" }, [["date","날짜별"],["who","사람별"]].map(([v, x]) => btn(x, () => { albumBy = v; render(); }, "chip" + (albumBy === v ? " on" : "")))),
    photos.length ? [...groups].map(([g, list]) => [h("h2", {}, g), list.map(one)]) : h("p", { class: "muted" }, "아직 사진이 없어요. 첫 사진을 올려 보세요.")];
}

/* ───── 오늘의 질문 ───── */
async function questionView() {
  const t = today();
  const [all, count] = await Promise.all([DB.list("answers"), DB.rpc("answer_count", { p_day: t })]);
  const ans = all.filter(a => a.day === t), answered = ans.some(a => a.member === me);
  const answer = kept(h("textarea", { placeholder: "내 답", maxlength: 1000, class: "short" }), "answer:" + t);
  const past = [...new Set(all.map(a => a.day))].filter(d => d < t).sort().reverse().slice(0, 30);
  const line = a => h("div", { class: "reply" }, h("b", {}, who(a.member).name + " "), a.body);
  return [back("오늘의 질문"),
    card("q", head("오늘", count + "명 답함"), h("div", { class: "body" }, todayQuestion()),
      answered ? ans.map(line) : [h("div", { class: "help" }, "🔒 내가 답해야 다른 가족의 답이 열려요"), answer,
        btn("답 보내기", async () => { if (!answer.value.trim()) return; await DB.add("answers", { day: t, body: answer.value.trim() }); answer.done(); render(); })]),
    past.length ? [h("h2", {}, "지난 답 모아 보기"), past.map(d => card("", head(+d.slice(5, 7) + "월 " + +d.slice(8) + "일"), h("div", {}, QUESTIONS[Math.floor(Date.parse(d) / 864e5) % QUESTIONS.length]), all.filter(a => a.day === d).map(line)))] : null];
}

/* ───── 마음 날씨 ───── */
async function weatherView() {
  const t = today();
  const [ws, rs] = await Promise.all([DB.list("weather", { day: t }), DB.list("reactions", { day: t })]);
  const mine = ws.find(w => w.member === me);
  const note = kept(h("input", { placeholder: "한마디 (안 써도 돼요)", maxlength: 60, value: mine?.note || "" }), "note:" + t);
  const setSky = async icon => { await DB.put("weather", { member: me, day: t, icon, note: note.value.trim() }); note.done(); render(); };
  const grid = h("div", { class: "grid2" }, members.map(m => {
    const w = ws.find(x => x.member === m.id), got = rs.filter(r => r.to_member === m.id);
    return h("div", { class: "wx" }, h("div", { class: "i" }, w?.icon || "❔"), h("b", {}, m.name),
      h("span", {}, w ? (SKY.find(s => s[0] === w.icon)?.[1] || "") + (w.note ? " · " + w.note : "") : "아직 안 골랐어요"),
      got.map(r => h("small", {}, who(r.from_member).name + ": " + REACT[r.kind])),
      w && m.id !== me && GLOOMY.includes(w.icon) ? h("div", { class: "row center" }, Object.entries(REACT).map(([k, label]) =>
        got.some(r => r.from_member === me && r.kind === k) ? null :
        btn(label, async () => { await DB.add("reactions", { to_member: m.id, day: t, kind: k }); toast(m.name + "에게 보냈어요"); render(); }, "chip"))) : null);
  }));
  return [back("마음 날씨"),
    card("", head("오늘 내 기분 날씨 고르기"), h("div", { class: "skies" }, SKY.map(([i, n]) => { const b = btn(i, () => setSky(i), "chip big" + (mine?.icon === i ? " on" : "")); b.append(h("small", {}, n)); return b; })), note,
      mine ? btn("한마디 저장", () => setSky(mine.icon), "btn ghost") : null),
    grid];
}

/* ───── 내 일기 ───── */
async function diaryView() {
  const title = h("h1", {}, "내 일기");
  if (pendingKey) return [title, card("q", head("일기 복구 열쇠 (지금 한 번만 보여요)"), h("div", { class: "rkey" }, pendingKey),
    h("div", {}, "비밀번호를 잊으면 이 열쇠로만 일기를 되찾아요. 종이에 적거나 인쇄해서 안전한 곳에 두세요."),
    btn("인쇄하기", () => print(), "btn ghost"), btn("적어 뒀어요", () => { pendingKey = null; render(); }))];
  if (!diaryKey) {
    const [row] = await DB.list("diary_keys", { member: me });
    const p1 = h("input", { type: "password", placeholder: "일기 비밀번호 (8자 이상)", autocomplete: "off" }), p2 = h("input", { type: "password", placeholder: "한 번 더" });
    if (!row) return [title, card("", head("일기 잠금 만들기"), h("p", { class: "muted" }, "일기는 이 비밀번호로 잠겨서 저장돼요. 비밀번호를 모르면 가족도 읽을 수 없어요. 로그인 비밀번호와 다르게, 길게(문장도 좋아요) 정할수록 안전해요."), p1, p2,
      btn("만들기", async () => {
        if (p1.value.length < 8 || p1.value !== p2.value) return toast("8자 이상, 두 칸이 같아야 해요.");
        const made = await LOCK.create(p1.value);
        try { await DB.add("diary_keys", { member: me, ...made.row }); }
        catch { toast("이미 만들어 둔 일기 잠금이 있어요."); return render(); }
        diaryKey = made.key; pendingKey = made.recovery; render();
      }))];
    const rk = h("input", { placeholder: "복구 열쇠", autocapitalize: "characters" });
    const rec = card("", head("비밀번호를 잊었어요"), rk, p2, btn("복구 열쇠로 새 비밀번호 만들기", async () => {
      if (p2.value.length < 8) return toast("새 비밀번호는 8자 이상이에요.");
      let r; try { r = await LOCK.recover(row, rk.value, p2.value); } catch { return toast("복구 열쇠가 맞지 않아요."); }
      await DB.put("diary_keys", r.row); diaryKey = r.key; render();
    }));
    p2.placeholder = "새 일기 비밀번호";
    return [title, h("form", { class: "card", onsubmit: run(async () => { try { diaryKey = await LOCK.unlock(row, p1.value); } catch { return toast("비밀번호가 맞지 않아요."); } render(); }) }, p1, h("button", { class: "btn" }, "일기 열기")), rec];
  }

  const rows = await DB.list("diary", { member: me });
  const all = {};
  for (const r of rows) if (r.day.startsWith(month)) all[r.day] = await LOCK.openText(diaryKey, r);
  const e = all[day] || { mood: 0, text: "", photos: [] };
  const dk = "diary:" + day, mk = "mood:" + day;
  const [y, m] = month.split("-").map(Number);
  const move = n => { month = key(new Date(y, m - 1 + n, 1)).slice(0, 7); day = month === today().slice(0, 7) ? today() : month + "-01"; render(); };
  const cal = h("div", { class: "cal" }, [..."일월화수목금토"].map(w => h("small", {}, w)));
  for (let i = new Date(y, m - 1, 1).getDay(); i > 0; i--) cal.append(h("span"));
  for (let n = 1; n <= new Date(y, m, 0).getDate(); n++) {
    const k = month + "-" + pad(n);
    cal.append(btn(n + (all[k] ? "\n" + (all[k].mood ? MOODS[all[k].mood - 1].split(" ")[0] : "•") : ""), () => { day = k; render(); }, "d" + (k === day ? " on" : "")));
  }
  let mood = unsaved.has(mk) ? unsaved.get(mk) : e.mood, photos = [...e.photos];
  const text = kept(h("textarea", { placeholder: "오늘 있었던 일, 마음에 남은 것", maxlength: 20000, value: e.text }), dk);
  const file = h("input", { type: "file", accept: "image/*", "aria-label": "사진 넣기" });
  const moodRow = h("div", { class: "row" }, MOODS.map((label, i) => btn(label, ev => { mood = mood === i + 1 ? 0 : i + 1; unsaved.set(mk, mood); [...moodRow.children].forEach((b, j) => b.classList.toggle("on", mood === j + 1)); }, "chip" + (mood === i + 1 ? " on" : ""))));
  const save = async () => {
    if (file.files[0]) {
      const path = me + "/" + crypto.randomUUID() + ".bin";
      await DB.upload("diary", path, await LOCK.lockBlob(diaryKey, await shrink(file.files[0])));
      photos.push(path);
    }
    await DB.put("diary", { member: me, day, ...(await LOCK.lockText(diaryKey, { mood, text: text.value, photos })) });
    text.done(); unsaved.delete(mk); toast("저장했어요"); render();
  };
  const pts = Object.keys(all).sort().filter(k => all[k].mood).map(k => +k.slice(8) + "일 " + MOODS[all[k].mood - 1].split(" ")[0]);
  return [title,
    card("", h("div", { class: "who" }, btn("‹", () => move(-1), "chip"), h("b", {}, y + "년 " + m + "월"), btn("›", () => move(1), "chip")), cal, head("이달의 기분 흐름"), h("div", {}, pts.join(" → ") || "기분을 고르면 여기에 이어져요.")),
    card("", head(+day.slice(5, 7) + "월 " + +day.slice(8) + "일"), moodRow, text,
      e.photos.map(p => h("div", {}, photo("diary", p, diaryKey), confirmBtn("사진 빼기", async () => { photos = photos.filter(x => x !== p); await save(); await DB.remove("diary", p); }))),
      h("label", { class: "file" }, "📷 사진 넣기 (안 해도 돼요)", file), unsaved.has(dk) || unsaved.has(mk) ? h("p", { class: "muted" }, "✏️ 아직 저장하지 않은 내용이 있어요") : null, btn("저장", save),
      all[day] ? confirmBtn("이 날 일기 지우기", async () => { await DB.del("diary", { member: me, day }); for (const p of e.photos) await DB.remove("diary", p); render(); }) : null),
    btn("일기 잠그기", () => { lockDiary(); render(); }, "btn ghost")];
}

function lockDiary() {
  diaryKey = null; pendingKey = null;
  for (const k of [...unsaved.keys()]) if (/^(diary|mood):/.test(k)) unsaved.delete(k);
  urls.forEach(u => URL.revokeObjectURL(u)); urls.clear();
}

/* ───── 추억 ───── */
async function memoryView() {
  const posts = await DB.list("posts");
  const ym = today().slice(0, 7);
  const album = posts.filter(p => p.kind === "thanks" && p.mode === "all" && key(new Date(p.created_at)).startsWith(ym));
  const old = draft?.kind === "birthday" ? draft : null; draft = null;
  const kind = select([["capsule","편지 (받는 날 고르기)"],["birthday","생일 롤링페이퍼 (생일에 열림)"]], old ? "birthday" : null);
  const openOn = kept(h("input", { type: "date", value: today(), min: today() }), "open-on");
  const openLabel = h("label", { class: "file" }, "받는 날", openOn);
  kind.onchange = () => openLabel.hidden = kind.value !== "capsule"; kind.onchange();
  const pending = await DB.rpc("pending_letters").catch(() => []);
  markSeen("letter");
  const to = select(others().map(m => [m.id, m.emoji + " " + m.name]), old?.target);
  const body = kept(h("textarea", { placeholder: "편지 쓰기", maxlength: 4000 }), "letter");
  const letters = posts.filter(p => p.kind === "capsule" || p.kind === "birthday");
  const size = select([["16","보통 글씨"],["19","큰 글씨"],["22","아주 큰 글씨"]], localStorage.getItem("size") || "16");
  size.onchange = () => { try { localStorage.setItem("size", size.value); } catch {} applySize(size.value); };
  return [h("h1", {}, "추억"),
    card("album", head(+ym.slice(5) + "월 가족 앨범"), album.length ? album.map(p => h("figure", {}, p.photo ? photo("shared", p.photo) : null, h("figcaption", {}, who(p.author).name + " · " + p.body))) : h("p", { class: "muted" }, "이번 달 좋았던 거를 올리면 여기 한 장에 모여요."), btn("앨범 인쇄·PDF", () => print(), "btn ghost")),
    h("div", { id: "letter-form" }, card("", head("편지 남기기"), kind, to, openLabel, body, btn("봉투에 넣기", async () => {
      if (!body.value.trim() || !to.value) return toast("받는 사람과 편지를 적어 주세요.");
      const row = { kind: kind.value, target: to.value, body: body.value.trim() };
      if (row.kind === "capsule") { if (!openOn.value || openOn.value < today()) return toast("받는 날은 오늘부터 고를 수 있어요."); row.open_on = openOn.value; }
      try { await DB.add("posts", row); } catch { return toast(row.kind === "birthday" ? "받는 사람의 생일이 등록돼 있는지 확인해 주세요." : "아직 준비 전이거나 인터넷이 끊겼어요."); }
      body.done(); openOn.done(); toast(row.open_on > today() ? md(row.open_on) + "에 열려요 💌" : "보냈어요 💌"); render();
    }))),
    (Array.isArray(pending) ? pending : []).map(l => card("wait", head("🔒 잠긴 편지", md(l.open_day) + " 열림"), h("div", {}, md(l.open_day) + "에 열리는 편지가 있어요"))),
    letters.map(p => { const shut = new Date(p.visible_at) > new Date(); return card(shut ? "wait" : "", head(KINDS[p.kind] + " · " + who(p.author).name + " → " + who(p.target).name, shut ? new Date(p.visible_at).toLocaleDateString("ko-KR") + " 열림" : "열림"), h("div", { class: "body" }, p.body)); }),
    card("", head("설정"), h("label", { class: "file" }, "글씨 크기", size), DB.demo ? null : passwordForm(), DB.demo ? null : keyForm(),
      btn("기록 보관용 파일 받기", async () => {
        const data = {}; for (const t of ["members","posts","replies","coupons","answers","weather","allowance","events","event_exceptions","errands","points","point_presets","point_settings","point_requests","chats"]) data[t] = await DB.list(t).catch(() => []);
        const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: "우리집일기장_백업_" + today() + ".json" }); a.click();
      }, "btn ghost"),
      DB.demo ? null : btn("로그아웃", async () => {
        try { const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription(); if (sub) { await DB.del("push_subs", { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch {}
        await DB.signOut(); location.reload(); // 남은 일기·사진이 다음 사람에게 보이지 않게 새로 연다
      }, "btn ghost"))];
}

function keyForm() {
  const cur = h("input", { type: "password", placeholder: "지금 로그인 비밀번호", autocomplete: "current-password" });
  return [cur, btn("로그인 복구 열쇠 새로 만들기", async () => {
    let r;
    try { r = await DB.rpc("new_recovery_code", { p_password: cur.value }); } catch { return toast("아직 준비 전이에요."); }
    if (r.startsWith("ok:")) return showKey(r.slice(3), () => render());
    toast(r === "wait" ? "여러 번 틀려서 한 시간 뒤에 다시 해 주세요." : "지금 비밀번호가 맞지 않아요.");
  }, "btn ghost")];
}
function passwordForm() {
  const old = h("input", { type: "password", placeholder: "바꾸기 전 비밀번호", autocomplete: "current-password" });
  const p = h("input", { type: "password", placeholder: "새 로그인 비밀번호 (8자 이상)", autocomplete: "new-password" });
  return [old, p, btn("로그인 비밀번호 바꾸기", async () => {
    if (p.value.length < 8) return toast("8자 이상이에요.");
    try { await DB.password(old.value, p.value); } catch { return toast("바꾸기 전 비밀번호를 확인해 주세요."); }
    old.value = p.value = ""; toast("바꿨어요");
  }, "btn ghost")];
}

/* ───── 채팅: 방 목록 → 방. chatRoom 은 undefined(목록) · null(가족 모두) · 방 id ───── */
let chatRoom, chatPick = false, chatRows = [], chatOpen = null, chatOn = false;
const chatEnd = () => scrollTo(0, document.documentElement.scrollHeight);
const seenKey = room => "chat:" + (room || "all");
const unread = rows => rows.filter(r => r.author !== me && Date.parse(r.created_at) > (Date.parse(seenAt(seenKey(r.room))) || 0)).length;
function chatRead(rows) {
  const last = rows.at(-1);
  if (last && !document.hidden) try { localStorage.setItem("seen:" + me + ":" + seenKey(last.room), last.created_at); } catch {}
}
// 메뉴의 안 읽은 수 (서버 준비 전이면 조용히 넘어간다)
const chatBadge = () => DB.chats().then(rows => {
  const n = unread(rows), b = document.querySelector("nav [data-tab=chat] b");
  b.hidden = !n; b.textContent = n > 99 ? "99+" : n;
}).catch(() => {});
const roomName = (room, list) => room ? members.filter(m => list.some(x => x.room === room && x.member === m.id)).map(m => m.name).join("·") : "가족 모두";
const clock = d => d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
function chatLines() {
  let shown = "";
  return chatRows.flatMap(r => {
    const d = new Date(r.created_at), k = key(d), mine = r.author === me;
    const text = h("div", { class: "bubble" }, r.body);
    const line = h("div", { class: "msg" + (mine ? " mine" : "") }, mine ? null : h("small", {}, tag(r.author)),
      h("div", { class: "said" }, text, h("time", {}, clock(d))));
    if (mine || isParent()) { // 누르면 지우기가 나온다
      text.setAttribute("role", "button"); text.tabIndex = 0;
      text.onclick = () => { chatOpen = chatOpen === r.id ? null : r.id; paintChat(); };
      if (chatOpen === r.id) line.append(confirmBtn("지우기", async () => { await DB.del("chats", { id: r.id }); chatOpen = null; await drawChat(); }, "한 번 더"));
    }
    const day = k === shown ? null : h("div", { class: "chatday" }, md(k));
    shown = k;
    return day ? [day, line] : [line];
  });
}
// 입력칸은 그대로 두고 말풍선만 다시 그린다
function paintChat(toEnd) {
  const log = document.querySelector("#chatlog");
  if (!log) return;
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 80;
  log.replaceChildren(...chatLines());
  if (toEnd || atEnd) chatEnd();
}
// 새 글이 왔거나 화면을 다시 열었을 때
async function drawChat(toEnd) {
  const room = chatRoom;
  if (tab === "chat" && room !== undefined) {
    const rows = await DB.chats(room).catch(() => null);
    if (rows && room === chatRoom) { chatRows = rows; paintChat(toEnd); chatRead(rows); }
  } else if (tab === "chat" && !chatPick) return render();
  await chatBadge();
}
const openRoom = room => { chatRoom = room; chatPick = false; chatOpen = null; scrollTo(0, 0); render(); };
function pickView() {
  const boxes = others().map(m => ({ id: m.id, box: h("input", { type: "checkbox" }) , name: tag(m.id) }));
  return [h("div", { class: "top" }, btn("‹ 목록", () => openRoom(undefined), "chip"), h("h1", {}, "새 대화")),
    card("", h("p", { class: "muted" }, "보낼 사람을 고르세요 (여러 명 가능)"),
      boxes.map(x => h("label", { class: "pickrow" }, x.box, h("span", {}, x.name))),
      btn("대화 시작", async () => {
        const ids = boxes.filter(x => x.box.checked).map(x => x.id);
        if (!ids.length) return toast("보낼 사람을 골라 주세요.");
        openRoom(await DB.rpc("open_room", { p_members: ids }));
      }))];
}
async function chatListView() {
  const [rooms, list] = await Promise.all([DB.list("chat_rooms"), DB.list("chat_members")]);
  const rows = await Promise.all([null, ...rooms.map(r => r.id)].map(async id => {
    const msgs = await DB.chats(id, 100);
    return { id, last: msgs.at(-1), n: unread(msgs), at: msgs.at(-1)?.created_at || rooms.find(r => r.id === id)?.created_at || "" };
  }));
  const [family, ...rest] = rows;
  rest.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const item = r => {
    const d = r.last && new Date(r.last.created_at);
    const el = h("div", { class: "card room", role: "button", tabindex: "0" },
      h("div", {}, h("b", {}, roomName(r.id, list)), h("p", { class: "muted" }, r.last ? r.last.body : "아직 글이 없어요")),
      h("div", { class: "side" }, h("small", {}, d ? (key(d) === today() ? clock(d) : md(key(d))) : ""), r.n ? h("i", {}, r.n > 99 ? "99+" : r.n) : null));
    el.onclick = () => openRoom(r.id);
    el.onkeydown = e => { if (e.key === "Enter") openRoom(r.id); };
    return el;
  };
  return [h("div", { class: "top" }, h("h1", {}, "💬 채팅"), btn("＋ 새 대화", () => { chatPick = true; scrollTo(0, 0); render(); }, "btn")),
    item(family), ...rest.map(item)];
}
async function chatRoomView() {
  const room = chatRoom;
  const [rows, list] = await Promise.all([DB.chats(room), DB.list("chat_members")]);
  chatRows = rows; chatRead(rows);
  const input = kept(h("input", { placeholder: "메시지", maxlength: 500, enterkeyhint: "send", autocomplete: "off", "aria-label": "메시지" }), seenKey(room));
  let busy = false;
  const form = h("form", { class: "chatbar", onsubmit: run(async () => {
    const body = input.value.trim();
    if (!body || busy) return;
    busy = true;
    try {
      const id = crypto.randomUUID();
      await DB.add("chats", { id, body, room });
      if (input.value.trim() === body) { input.value = ""; input.done(); }
      DB.ping({ chat: id });
      await drawChat(true);
    } finally { busy = false; }
  }) }, input, h("button", { class: "btn", onmousedown: e => e.preventDefault() }, "보내기"));
  const log = h("div", { id: "chatlog" }, rows.length ? chatLines() : h("p", { class: "muted" }, "첫 이야기를 남겨 보세요"));
  setTimeout(() => { form.style.bottom = document.querySelector("nav").offsetHeight + "px"; chatEnd(); });
  return [h("div", { class: "top" }, btn("‹ 목록", () => openRoom(undefined), "chip"), h("h1", {}, roomName(room, list))), log, form];
}
async function chatView() {
  try { return chatPick ? pickView() : await (chatRoom === undefined ? chatListView() : chatRoomView()); }
  catch (x) { console.warn(x); return [h("h1", {}, "💬 채팅"), card("", h("p", { class: "muted" }, "채팅을 불러오지 못했어요. 잠시 뒤 다시 들어와 주세요."))]; }
}

const VIEWS = { chat: chatView, album: albumView, question: questionView, weather: weatherView, home: homeView, cal: calendarView, diary: diaryView, family: familyView, memory: memoryView };
let turn = 0;
async function render() {
  const n = ++turn, shown = tab;
  try {
    members = await DB.list("members"); // 새로 가입한 가족이 바로 보이게 매번 다시 읽는다
    const nodes = await VIEWS[shown]();
    if (n !== turn) return;
    const y = scrollY;
    $("#view").className = shown;
    $("#view").replaceChildren(...(DB.demo ? [h("p", { class: "demo" }, "예시 모드 · 서버를 연결하기 전이라 새로 열면 사라져요")] : []), ...nodes.flat(9).filter(Boolean));
    scrollTo(0, y);
  } catch (x) { console.error(x); toast("불러오지 못했어요. 인터넷을 확인해 주세요."); }
  $("nav").hidden = false;
  if (!chatOn) { chatOn = true; DB.watch("chats", () => drawChat()); }
  chatBadge();
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === (["album","question","weather"].includes(tab) ? "home" : tab)));
}
const applySize = s => document.documentElement.style.fontSize = s + "px";

async function start() {
  me = await DB.uid();
  if (!me) return loginView(false);
  members = await DB.list("members");
  if (!members.some(m => m.id === me)) return loginView(true);
  render();
}
// 카카오톡·인스타 안에서 열면 알림과 홈 화면 추가가 안 되므로, 바깥 브라우저로 안내한다
const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|Line\//i.exec(UA);
if (inApp) {
  const kakao = /KAKAOTALK/i.test(inApp[0]), browser = isAndroid ? "크롬(또는 삼성 인터넷)" : "사파리";
  const how = h("p", { hidden: !kakao ? true : null },
    (kakao ? "버튼이 안 되면 오른쪽 아래 ⋯ (안 보이면 오른쪽 위 ⋮) 를 누르고 '다른 브라우저로 열기'를 골라 주세요." : "오른쪽 위 ⋯ 를 누르고 '외부 브라우저에서 열기'를 골라 주세요.") + " 처음 한 번은 아이디·비밀번호로 다시 들어가야 해요.");
  document.body.prepend(h("div", { class: "inapp" },
    h("button", { type: "button", onclick: () => { if (kakao) location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href); else how.hidden = !how.hidden; } },
      browser + "로 열어야 알림과 홈 화면 추가가 돼요 " + (kakao ? "(눌러서 열기)" : "(누르면 방법)")), how));
}

// 홈 화면에 추가
let installEvent = null;
const joined = () => members.some(m => m.id === me);
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; if (joined() && tab === "home") render(); });
addEventListener("appinstalled", () => { installEvent = null; if (joined()) render(); });
const snoozed = () => { try { return Date.now() < +localStorage.getItem("install-later"); } catch { return false; } };
function installBar() {
  if (installed() || inApp || snoozed() || !(isIOS || isAndroid || installEvent)) return null;
  const bar = h("div", { class: "install" },
    btn("📲 홈 화면에 추가", async () => {
      if (installEvent) { const e = installEvent; installEvent = null; await e.prompt(); await e.userChoice; return render(); }
      installGuide();
    }, "btn"),
    btn("다음에", () => { try { localStorage.setItem("install-later", Date.now() + 7 * 864e5); } catch {} bar.remove(); }, "chip"),
    h("p", { class: "muted" }, "추가하면 로그인이 계속 유지돼요" + (isIOS ? " (추가한 아이콘에서 처음 한 번만 다시 로그인)" : "")));
  return bar;
}
// 아이폰은 웹 화면이 직접 추가할 수 없어서 순서를 그림으로 보여 준다
function installGuide() {
  const steps = isIOS
    ? [["⬆️", "① 공유 버튼 누르기 (네모에서 화살표가 나온 모양. 안 보이면 ⋯ 를 먼저)"], ["➕", "② '홈 화면에 추가' 고르기 (아래로 내리면 있어요)"], ["✅", "③ 오른쪽 위 '추가' 누르기"]]
    : [["⋮", "① 브라우저 메뉴(⋮ 또는 ≡) 누르기"], ["➕", "② '홈 화면에 추가' 또는 '현재 페이지 추가 → 홈 화면' 고르기"], ["✅", "③ '추가' 누르기"]];
  const ui = h("div", { class: "guide", role: "dialog" },
    h("div", { class: "card" }, h("b", {}, "홈 화면에 추가하는 법"), steps.map(([i, t]) => h("div", { class: "step" }, h("span", {}, i), h("div", {}, t))), h("button", { type: "button", class: "btn", onclick: () => ui.remove() }, "알겠어요")),
    isIOS ? h("div", { class: "arrow", "aria-hidden": "true" }, "⬇️ 공유 버튼은 보통 화면 아래(또는 주소창 옆)에 있어요") : null);
  document.body.append(ui);
}

// 3분 넘게 다른 화면에 있었으면 일기를 다시 잠근다
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && chatOn) drawChat(); // 화면을 다시 열면 밀린 채팅을 읽는다
  if (document.hidden) hiddenAt = Date.now();
  else if (diaryKey && !pendingKey && hiddenAt && Date.now() - hiddenAt > 180000) { lockDiary(); if (tab === "diary") render(); }
});
document.querySelectorAll("nav button").forEach(b => b.onclick = () => { tab = b.dataset.tab; chatRoom = undefined; chatPick = false; scrollTo(0, 0); render(); });
try { applySize(localStorage.getItem("size") || 16); } catch {}
start().catch(x => { console.error(x); toast("서버에 연결하지 못했어요."); });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
