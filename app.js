(() => {
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, "0");
const key = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => key(new Date());
const MOODS = ["😣 힘듦", "😕 울적", "😐 보통", "🙂 좋음", "😄 아주 좋음"];
const SKY = [["☀️","맑음"],["⛅","구름 조금"],["☁️","흐림"],["🌧️","비"],["⛈️","천둥"],["🌈","무지개"]];
const GLOOMY = ["☁️","🌧️","⛈️"];
const REACT = { hug: "🤗 안아 주기", cheer: "💪 힘내", snack: "🍪 간식 줄게" };
const KINDS = { wish: "소원", hurt: "서운한 거", thanks: "좋았던·고마운 거", question: "질문", capsule: "타임캡슐", birthday: "생일 롤링페이퍼" };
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

let me = null, members = [], tab = "home", draft = null, filter = "all", diaryKey = null, month = today().slice(0, 7), day = today(), pendingKey = null;
const who = id => members.find(m => m.id === id) || { name: "가족", emoji: "👤" };
const tag = id => who(id).emoji + " " + who(id).name;
const others = () => members.filter(m => m.id !== me);
const when = iso => { const d = new Date(iso); return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + d.getHours() + "시"; };

async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const r = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("사진")), "image/jpeg", .82));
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

/* ───── 로그인 ───── */
function loginView(joining) {
  const id = h("input", { placeholder: "아이디 (영어·숫자)", autocapitalize: "none", autocomplete: "username" });
  const pw = h("input", { type: "password", placeholder: "비밀번호 (8자 이상)", autocomplete: "current-password" });
  const code = h("input", { placeholder: "우리집 가입코드" });
  const name = h("input", { placeholder: "집에서 부르는 이름", maxlength: 12 });
  const emoji = select(["🌷","🌳","🌱","🐣","🐻","🐰","🦊","🐼"].map(x => [x, x]));
  const birth = h("input", { type: "date", "aria-label": "생일" });
  const msg = h("p", { class: "muted" });
  const role = select([["child","자녀"],["parent","엄마·아빠"]]);
  const enter = async () => {
    if (!/^[a-z0-9._-]{2,20}$/i.test(id.value.trim()) || pw.value.length < 8) return msg.textContent = "아이디는 영어·숫자 2자 이상, 비밀번호는 8자 이상이에요.";
    try { joining ? await DB.signUp(id.value, pw.value) : await DB.signIn(id.value, pw.value); }
    catch { return msg.textContent = "아이디나 비밀번호를 확인해 주세요."; }
    if (joining) {
      const r = await DB.rpc("join_family", { p_code: code.value.trim(), p_name: name.value.trim(), p_emoji: emoji.value, p_birthday: birth.value || null, p_role: role.value });
      if (r !== "ok") return msg.textContent = r === "wait" ? "여러 번 틀려서 한 시간 뒤에 다시 해 주세요." : "가입코드를 확인해 주세요.";
    }
    await start();
  };
  $("#view").replaceChildren(h("h1", {}, "우리집 일기장"),
    card("", id, pw, joining ? [code, name, head("나는"), role, head("내 그림"), emoji, head("생일"), birth] : null, msg,
      btn(joining ? "가족으로 들어가기" : "들어가기", enter),
      btn(joining ? "이미 계정이 있어요" : "처음이에요", () => loginView(!joining), "btn ghost")));
  $("nav").hidden = true;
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
const SUB = [["all","전체"],["wish","소원"],["hurt","서운한 거"],["thanks","고마운 거"],["question","질문"],["money","용돈"],["coupon","쿠폰"]];
async function familyView() {
  const top = [h("h1", {}, "가족 공유칸"), h("div", { class: "row" }, SUB.map(([v, t]) => btn(t, () => { filter = v; render(); }, "chip" + (filter === v ? " on" : ""))))];
  if (filter === "money") return [...top, ...(await moneyView())];
  if (filter === "coupon") return [...top, ...(await couponView())];
  const [posts, replies, hearts] = await Promise.all([DB.list("posts"), DB.list("replies"), DB.list("hearts")]);
  const kind = ["wish","hurt","question","thanks"].includes(filter) ? filter : "thanks";
  const form = kind === "question" ? questionForm() : postForm(kind);
  const list = posts.filter(p => ["wish","hurt","thanks","question"].includes(p.kind) && (filter === "all" || p.kind === filter)).map(p => postCard(p, replies, hearts));
  return [...top,
    filter === "all" ? h("div", { class: "row" }, [["thanks","고마운 거 쓰기"],["wish","소원 쓰기"],["hurt","서운한 거 쓰기"],["question","질문하기"]].map(([v, t]) => btn(t, () => { filter = v; render(); }, "btn ghost"))) : form,
    list.length ? list : h("p", { class: "muted" }, "아직 글이 없어요. 첫 글을 남겨 보세요.")];
}

function postForm(kind) {
  const old = draft?.kind === kind ? draft : null; draft = null;
  const body = h("textarea", { placeholder: "적어 보세요 (이모지만도 좋아요 😊)", maxlength: 4000, class: "short", value: old?.body || "" });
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
    ["~할 때 조금 속상했어", "내 마음은 ~였어", "다음엔 ~해 주면 좋겠어"].map(t => btn(t, () => { body.value += (body.value ? " " : "") + t; body.focus(); }, "chip")))) : null;
  return card("", head("새 글 · " + KINDS[kind], kind === "hurt" ? "하루 뒤 전해져요" : ""), body, help, h("div", { class: "muted" }, "누가 볼 수 있게 할까요?"), mode, who1, hint, file,
    btn(kind === "hurt" ? "숙성함에 넣기" : "올리기", async () => {
      if (!body.value.trim()) return toast("내용을 적어 주세요.");
      const m = mode.get(), people = m === "all" ? [] : who1.get();
      if (m !== "all" && !people.length) return toast("사람을 골라 주세요.");
      let path = null;
      if (file?.files[0]) { path = me + "/" + crypto.randomUUID() + ".jpg"; await DB.upload("shared", path, await shrink(file.files[0])); }
      await DB.add("posts", { kind, body: body.value.trim(), mode: m, people, photo: path });
      toast(kind === "hurt" ? "숙성함에 넣었어요. 내일 전해져요." : "올렸어요!");
      render();
    }));
}

function questionForm() {
  const body = h("textarea", { placeholder: "궁금한 걸 물어보세요", maxlength: 4000, class: "short" });
  const ask = picker(others());
  const except = picker(others()); except.hidden = true;
  const scope = choice([["ask","답할 사람과 나만"],["all","가족 모두"],["except","이 사람 빼고"]], "ask", v => except.hidden = v !== "except");
  return card("", head("새 질문"), body,
    h("div", { class: "row" }, h("span", { class: "muted" }, "질문 예시"), ["엄마는 어릴 때 꿈이 뭐였어?", "이번 주말 뭐 먹고 싶어?", "요즘 제일 재밌는 건?"].map(t => btn(t, () => { body.value = t; }, "chip"))),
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
      toast("물어봤어요!"); render();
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
  const reply = h("input", { placeholder: q ? "답 쓰기" : "답글", maxlength: 1000 });
  return card(waiting || forMe ? "wait" : "",
    head(tag(p.author) + " · " + KINDS[p.kind] + (q ? " → " + (p.askees.length ? nameList(p.askees) : "모두") : ""), waiting ? when(p.visible_at) + "에 전해져요" : when(p.created_at)),
    h("div", { class: "muted" }, "보이는 사람: " + scopeText(p)),
    h("div", { class: "body" }, p.body),
    p.photo ? photo("shared", p.photo) : null,
    p.done ? h("span", { class: "stamp" }, "이뤘다!") : null,
    replies.filter(r => r.post_id === p.id).map(r => h("div", { class: "reply" }, h("b", {}, who(r.author).name + " "), r.body)),
    left.length ? h("div", { class: "row" }, h("span", { class: "badge" }, forMe ? "내 답 기다리는 중" : nameList(left) + " 답 기다리는 중")) : null,
    waiting ? null : h("form", { class: "row", onsubmit: run(async () => { if (!reply.value.trim()) return; await DB.add("replies", { post_id: p.id, body: reply.value.trim() }); render(); }) }, reply, h("button", { class: "chip" }, q ? "답하기" : "답글")),
    h("div", { class: "row" },
      waiting ? null : btn("❤️ " + hs.length, async () => { liked ? await DB.del("hearts", { post_id: p.id, member: me }) : await DB.add("hearts", { post_id: p.id }); render(); }, "chip" + (liked ? " on" : "")),
      p.kind === "wish" && !p.done ? btn("이뤘다 도장", async () => { await DB.rpc("grant_wish", { p_id: p.id }); render(); }, "chip") : null,
      // 캘린더는 가족 모두가 보므로, 가족 모두에게 보인 소원만 옮길 수 있다
      p.kind === "wish" && p.mode === "all" ? btn("일정으로", () => { draft = { kind: "event", title: p.body.slice(0, 60) }; tab = "cal"; scrollTo(0, 0); render(); }, "chip") : null,
      mine && waiting ? btn("고치기", async () => { draft = { kind: "hurt", body: p.body, mode: p.mode, people: p.people }; await DB.del("posts", { id: p.id }); filter = "hurt"; toast("고쳐서 다시 넣어 주세요. 하루는 다시 세요."); scrollTo(0, 0); render(); }, "chip") : null,
      mine ? confirmBtn("지우기", async () => { await DB.del("posts", { id: p.id }); if (p.photo) await DB.remove("shared", p.photo); render(); }) : null));
}

/* ───── 용돈 요청 (기록만) ───── */
async function moneyView() {
  const rows = await DB.list("allowance");
  const parents = others().filter(m => m.role === "parent");
  const amount = h("input", { type: "number", inputmode: "numeric", min: 1, step: 500, placeholder: "금액(원)" });
  const to = choice(parents.map(m => [m.id, m.emoji + " " + m.name]), parents[0]?.id);
  const reason = h("input", { placeholder: "사유 (꼭 써야 보낼 수 있어요)", maxlength: 300 });
  const open = h("input", { type: "checkbox", class: "check" });
  const form = who(me).role === "child" && parents.length ? card("", head("새 요청"), amount, to, reason,
    h("div", { class: "row" }, ["친구 생일 선물", "준비물", "시험 잘 봐서"].map(t => btn(t, () => { reason.value = t; }, "chip"))),
    h("label", { class: "muted" }, open, " 가족 모두에게도 보이기 (기본: 나와 그 부모만)"),
    btn("요청 보내기", async () => {
      const n = Math.floor(Number(amount.value));
      if (!(n > 0 && n <= 10000000)) return toast("금액을 확인해 주세요.");
      if (!reason.value.trim()) return toast("사유를 써야 보낼 수 있어요.");
      await DB.add("allowance", { parent: to.get(), amount: n, reason: reason.value.trim(), open: open.checked });
      toast("요청했어요"); render();
    })) : null;
  const pending = rows.filter(r => r.status === "wait").map(r => {
    const note = h("input", { placeholder: "한마디 남기기", maxlength: 300 });
    const part = h("input", { type: "number", inputmode: "numeric", min: 0, max: r.amount, placeholder: "일부 수락 금액" });
    const decide = async status => {
      if (status === "part" && !(Number(part.value) > 0 && Number(part.value) < r.amount)) return toast("일부 금액을 요청보다 작게 적어 주세요.");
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

/* ───── 소원 쿠폰 ───── */
async function couponView() {
  const coupons = await DB.list("coupons");
  const cTo = select(others().map(m => [m.id, m.emoji + " " + m.name])), cTitle = h("input", { placeholder: "예: 설거지 면제권", maxlength: 40 });
  return [card("", head("소원 쿠폰 선물하기"), cTo, cTitle, btn("선물하기", async () => { if (!cTitle.value.trim() || !cTo.value) return; await DB.add("coupons", { to_member: cTo.value, title: cTitle.value.trim() }); toast("선물했어요 🎟️"); render(); })),
    coupons.filter(c => c.to_member === me || c.from_member === me).map(c => card("",
      head("🎟️ " + c.title, who(c.from_member).name + " → " + who(c.to_member).name),
      c.confirmed_at ? h("span", { class: "stamp" }, "사용 완료")
        : c.used_at ? (c.from_member === me ? btn("썼다는 거 확인", async () => { await DB.rpc("confirm_coupon", { p_id: c.id }); render(); }) : h("span", { class: "muted" }, "준 사람의 확인을 기다려요"))
        : (c.to_member === me ? btn("지금 쓰기", async () => { await DB.rpc("use_coupon", { p_id: c.id }); render(); }) : h("span", { class: "muted" }, "아직 안 썼어요"))))];
}
// 한 번 더 눌러야 지워지는 버튼
function confirmBtn(text, fn) {
  const b = h("button", { type: "button", class: "chip" }, text);
  b.onclick = run(async () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "한 번 더 누르면 지워요"; return; } await fn(); });
  return b;
}

/* ───── 캘린더 ───── */
const COLORS = ["#d0587e","#3f7f55","#3c78c2","#d08a1e","#8a63b8","#c0573c"];
const color = id => COLORS[Math.max(0, members.findIndex(m => m.id === id)) % COLORS.length];
const addDays = (k, n) => { const [y, m, d] = k.split("-").map(Number); return key(new Date(y, m - 1, d + n)); };
// 그 날의 일정 (매주 반복과 생일 포함)
function onDay(events, k) {
  const dow = d => new Date(d + "T00:00").getDay();
  const list = events.filter(e => e.day === k || (e.weekly && e.day < k && dow(e.day) === dow(k)));
  for (const m of members) if (m.birthday && m.birthday.slice(5) === k.slice(5)) list.push({ title: "🎂 " + m.name + " 생일", people: [m.id], at: null, birthday: true });
  return list.sort((a, b) => (a.at || "").localeCompare(b.at || ""));
}
const eventRow = (e, label, extra) => h("div", { class: "ev" }, h("i", { style: "background:" + (e.people.length ? color(e.people[0]) : "#2b6c8f") }),
  h("span", {}, label + (e.at ? " " + e.at.slice(0, 5) : "")), h("span", {}, e.title + (e.people.length ? " (" + nameList(e.people) + ")" : " (모두)") + (e.weekly ? " 🔁" : ""), extra));
let calMonth = today().slice(0, 7), calDay = today();
async function calendarView() {
  const events = await DB.list("events");
  const old = draft?.kind === "event" ? draft : null; draft = null;
  const [y, m] = calMonth.split("-").map(Number);
  const move = n => { calMonth = key(new Date(y, m - 1 + n, 1)).slice(0, 7); calDay = calMonth === today().slice(0, 7) ? today() : calMonth + "-01"; render(); };
  const grid = h("div", { class: "cal" }, [..."일월화수목금토"].map(w => h("small", {}, w)));
  for (let i = new Date(y, m - 1, 1).getDay(); i > 0; i--) grid.append(h("span"));
  for (let n = 1; n <= new Date(y, m, 0).getDate(); n++) {
    const k = calMonth + "-" + pad(n);
    const b = btn(String(n), () => { calDay = k; render(); }, "d" + (k === calDay ? " on" : ""));
    b.append(h("u", {}, onDay(events, k).slice(0, 4).map(e => h("s", { style: "background:" + (e.people.length ? color(e.people[0]) : "#2b6c8f") }))));
    grid.append(b);
  }
  const week = [];
  for (let i = 0; i < 7; i++) { const k = addDays(today(), i); for (const e of onDay(events, k)) week.push(eventRow(e, i === 0 ? "오늘" : i === 1 ? "내일" : "일월화수목금토"[new Date(k + "T00:00").getDay()])); }
  const title = h("input", { placeholder: "예: 첫째 영어 학원", maxlength: 60, value: old?.title || "" });
  const date = h("input", { type: "date", value: calDay, "aria-label": "날짜" }), time = h("input", { type: "time", "aria-label": "시간" });
  const people = picker(members, [], "👨‍👩‍👧‍👦 가족 모두"), weekly = h("input", { type: "checkbox", class: "check" });
  const soon = members.filter(x => x.id !== me && x.birthday).map(x => { let k = today().slice(0, 4) + x.birthday.slice(4); if (k < today()) k = +k.slice(0, 4) + 1 + k.slice(4); return [k, x]; }).filter(([k]) => k <= addDays(today(), 30));
  return [h("h1", {}, "가족 캘린더"),
    h("div", { class: "row" }, members.map(x => h("span", { class: "chip", style: "color:" + color(x.id) }, "● " + x.name))),
    card("", h("div", { class: "who" }, btn("‹", () => move(-1), "chip"), h("b", {}, y + "년 " + m + "월"), btn("›", () => move(1), "chip")), grid),
    card("", head(+calDay.slice(5, 7) + "월 " + +calDay.slice(8) + "일"), onDay(events, calDay).map(e => eventRow(e, "", e.id ? confirmBtn("지우기", async () => { await DB.del("events", { id: e.id }); render(); }) : null)), onDay(events, calDay).length ? null : h("div", { class: "muted" }, "일정이 없어요")),
    card("", head("이번 주 일정"), week.length ? week : h("div", { class: "muted" }, "이번 주는 비어 있어요")),
    soon.map(([k, x]) => card("wait", h("div", {}, "🎂 " + +k.slice(5, 7) + "월 " + +k.slice(8) + "일 " + x.name + " 생일"), btn("롤링페이퍼 쓰기", () => { tab = "memory"; draft = { kind: "birthday", target: x.id }; scrollTo(0, 0); render(); }, "btn ghost"))),
    card("", head(old ? "소원을 일정으로" : "일정 넣기"), title, date, time, h("div", { class: "muted" }, "누구 일정?"), people, h("label", { class: "muted" }, weekly, " 매주 반복"),
      btn("넣기", async () => {
        if (!title.value.trim() || !date.value) return toast("내용과 날짜를 적어 주세요.");
        await DB.add("events", { title: title.value.trim(), day: date.value, at: time.value || null, people: people.get(), weekly: weekly.checked });
        calDay = date.value; calMonth = date.value.slice(0, 7); toast("넣었어요. 가족 모두에게 보여요."); render();
      })),
    pushButton()];
}

// 일정 알림 켜기 (아이폰은 홈 화면에 설치한 앱에서만 된다)
function pushButton() {
  if (DB.demo) return h("p", { class: "muted" }, "알림: 서버를 연결한 뒤 켤 수 있어요 (전날 저녁·당일 아침)");
  if (!("PushManager" in window) || !("serviceWorker" in navigator)) return h("p", { class: "muted" }, "여기서는 알림을 켤 수 없어요. 아이폰은 사파리로 열고 '홈 화면에 추가'한 뒤 그 아이콘으로 들어오면 켤 수 있어요. 알림이 없어도 홈 맨 위에서 오늘·내일 일정을 볼 수 있어요.");
  return btn("이 기기에서 일정 알림 켜기", async () => {
    const pub = await DB.rpc("push_public_key");
    if (!pub) return toast("알림 서버가 아직 준비 전이에요.");
    if ((await Notification.requestPermission()) !== "granted") return toast("알림이 허용되지 않았어요.");
    const reg = await navigator.serviceWorker.ready;
    const raw = Uint8Array.from(atob(pub.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
    await DB.put("push_subs", { endpoint: sub.endpoint, member: me, sub: sub.toJSON() });
    toast("알림을 켰어요");
  }, "btn ghost");
}

/* ───── 홈 ───── */
async function homeView() {
  const t = today();
  const [events, ws, rs, ans, count, posts, replies, money, coupons] = await Promise.all([DB.list("events"), DB.list("weather", { day: t }), DB.list("reactions", { day: t }), DB.list("answers", { day: t }), DB.rpc("answer_count", { p_day: t }), DB.list("posts"), DB.list("replies"), DB.list("allowance"), DB.list("coupons")]);
  const soon = [0, 1].flatMap(i => onDay(events, addDays(t, i)).map(e => eventRow(e, i ? "내일" : "오늘")));
  const mine = ws.find(w => w.member === me);
  const note = h("input", { placeholder: "한마디 (안 써도 돼요)", maxlength: 60, value: mine?.note || "" });
  const setSky = async icon => { await DB.put("weather", { member: me, day: t, icon, note: note.value.trim() }); render(); };
  const grid = h("div", { class: "grid2" }, members.map(m => {
    const w = ws.find(x => x.member === m.id), got = rs.filter(r => r.to_member === m.id);
    const card_ = h("div", { class: "wx" }, h("div", { class: "i" }, w?.icon || "❔"), h("b", {}, m.name),
      h("span", {}, w ? (SKY.find(s => s[0] === w.icon)?.[1] || "") + (w.note ? " · " + w.note : "") : m.id === me ? "오늘 기분 날씨를 아직 안 골랐어요 · 아래에서 골라 주세요" : "오늘 기분 날씨를 아직 안 골랐어요"),
      got.map(r => h("small", {}, who(r.from_member).name + ": " + REACT[r.kind])),
      w && m.id !== me && GLOOMY.includes(w.icon) ? h("div", { class: "row center" }, Object.entries(REACT).map(([k, label]) =>
        got.some(r => r.from_member === me && r.kind === k) ? null :
        btn(label, async () => { await DB.add("reactions", { to_member: m.id, day: t, kind: k }); toast(m.name + "에게 보냈어요"); render(); }, "chip"))) : null);
    // 내 칸을 누르면 아래 날씨 고르는 곳으로 내려간다
    if (m.id === me) { card_.classList.add("tap"); card_.setAttribute("role", "button"); card_.tabIndex = 0; card_.onclick = card_.onkeydown = e => { if (e.type === "keydown" && e.key !== "Enter") return; document.getElementById("pick-sky").scrollIntoView({ behavior: "smooth", block: "center" }); }; }
    return card_;
  }));
  const go = (label, text, f) => h("div", { class: "row" }, h("span", { class: "badge" }, label), btn(text, () => { tab = "family"; filter = f; scrollTo(0, 0); render(); }, "chip"));
  const asks = posts.filter(p => p.kind === "question" && p.author !== me && waitingFor(p, replies).includes(me)).length;
  const reqs = money.filter(r => r.status === "wait" && r.parent === me).length;
  const todo = [asks ? go("답 기다리는 중", "나에게 온 질문 " + asks + "개 ›", "question") : null, reqs ? go("용돈 요청", reqs + "건 ›", "money") : null,
    coupons.some(c => c.from_member === me && c.used_at && !c.confirmed_at) ? go("쿠폰", "사용 확인 ›", "coupon") : null].filter(Boolean);
  const q = QUESTIONS[Math.floor(Date.parse(t) / 864e5) % QUESTIONS.length];
  const answered = ans.some(a => a.member === me);
  const answer = h("textarea", { placeholder: "내 답", maxlength: 1000, class: "short" });
  return [h("h1", {}, "오늘 우리집"),
    card("q", head("📌 오늘·내일 일정", soon.length + "개"), soon.length ? soon : h("div", { class: "muted" }, "일정이 없어요")),
    grid,
    h("div", { id: "pick-sky" }, card("", head("내 날씨 고르기"), h("div", { class: "skies" }, SKY.map(([i, n]) => { const b = btn(i, () => setSky(i), "chip big" + (mine?.icon === i ? " on" : "")); b.append(h("small", {}, n)); return b; })), note,
      mine ? btn("한마디 저장", () => setSky(mine.icon), "btn ghost") : null)),
    todo.length ? card("", head("나를 기다리는 것"), todo) : null,
    card("q", head("오늘의 가족 질문", count + "명 답함"), h("div", { class: "body" }, q),
      answered ? ans.map(a => h("div", { class: "reply" }, h("b", {}, who(a.member).name + " "), a.body))
               : [h("div", { class: "help" }, "🔒 내가 답해야 다른 가족의 답이 열려요"), answer, btn("답 보내기", async () => { if (!answer.value.trim()) return; await DB.add("answers", { day: t, body: answer.value.trim() }); render(); })])];
}

/* ───── 내 일기 ───── */
async function diaryView() {
  const title = h("h1", {}, "내 일기");
  if (pendingKey) return [title, card("q", head("복구 열쇠 (지금 한 번만 보여요)"), h("div", { class: "rkey" }, pendingKey),
    h("div", {}, "비밀번호를 잊으면 이 열쇠로만 일기를 되찾아요. 종이에 적거나 인쇄해서 안전한 곳에 두세요."),
    btn("인쇄하기", () => print(), "btn ghost"), btn("적어 뒀어요", () => { pendingKey = null; render(); }))];
  if (!diaryKey) {
    const [row] = await DB.list("diary_keys", { member: me });
    const p1 = h("input", { type: "password", placeholder: "일기 비밀번호 (8자 이상)" }), p2 = h("input", { type: "password", placeholder: "한 번 더" });
    if (!row) return [title, card("", head("일기 잠금 만들기"), h("p", { class: "muted" }, "일기는 이 비밀번호로 잠겨서 저장돼요. 다른 가족도, 서버 주인도 읽을 수 없어요. 로그인 비밀번호와 다르게 정해 주세요."), p1, p2,
      btn("만들기", async () => {
        if (p1.value.length < 8 || p1.value !== p2.value) return toast("8자 이상, 두 칸이 같아야 해요.");
        const made = await LOCK.create(p1.value);
        await DB.put("diary_keys", { member: me, ...made.row });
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
  const [y, m] = month.split("-").map(Number);
  const move = n => { month = key(new Date(y, m - 1 + n, 1)).slice(0, 7); day = month === today().slice(0, 7) ? today() : month + "-01"; render(); };
  const cal = h("div", { class: "cal" }, [..."일월화수목금토"].map(w => h("small", {}, w)));
  for (let i = new Date(y, m - 1, 1).getDay(); i > 0; i--) cal.append(h("span"));
  for (let n = 1; n <= new Date(y, m, 0).getDate(); n++) {
    const k = month + "-" + pad(n);
    cal.append(btn(n + (all[k] ? "\n" + (all[k].mood ? MOODS[all[k].mood - 1].split(" ")[0] : "•") : ""), () => { day = k; render(); }, "d" + (k === day ? " on" : "")));
  }
  let mood = e.mood, photos = [...e.photos];
  const text = h("textarea", { placeholder: "오늘 있었던 일, 마음에 남은 것", maxlength: 20000, value: e.text });
  const file = h("input", { type: "file", accept: "image/*", "aria-label": "사진 넣기" });
  const moodRow = h("div", { class: "row" }, MOODS.map((label, i) => btn(label, ev => { mood = mood === i + 1 ? 0 : i + 1; [...moodRow.children].forEach((b, j) => b.classList.toggle("on", mood === j + 1)); }, "chip" + (mood === i + 1 ? " on" : ""))));
  const save = async () => {
    if (file.files[0]) {
      const path = me + "/" + crypto.randomUUID() + ".bin";
      await DB.upload("diary", path, await LOCK.lockBlob(diaryKey, await shrink(file.files[0])));
      photos.push(path);
    }
    await DB.put("diary", { member: me, day, ...(await LOCK.lockText(diaryKey, { mood, text: text.value, photos })) });
    toast("저장했어요"); render();
  };
  const pts = Object.keys(all).sort().filter(k => all[k].mood).map(k => +k.slice(8) + "일 " + MOODS[all[k].mood - 1].split(" ")[0]);
  return [title,
    card("", h("div", { class: "who" }, btn("‹", () => move(-1), "chip"), h("b", {}, y + "년 " + m + "월"), btn("›", () => move(1), "chip")), cal, head("이달의 기분 흐름"), h("div", {}, pts.join(" → ") || "기분을 고르면 여기에 이어져요.")),
    card("", head(+day.slice(5, 7) + "월 " + +day.slice(8) + "일"), moodRow, text,
      e.photos.map(p => h("div", {}, photo("diary", p, diaryKey), confirmBtn("사진 빼기", async () => { photos = photos.filter(x => x !== p); await save(); await DB.remove("diary", p); }))),
      file, btn("저장", save),
      all[day] ? confirmBtn("이 날 일기 지우기", async () => { await DB.del("diary", { member: me, day }); for (const p of e.photos) await DB.remove("diary", p); render(); }) : null),
    btn("일기 잠그기", () => { diaryKey = null; urls.clear(); render(); }, "btn ghost")];
}

/* ───── 추억 ───── */
async function memoryView() {
  const posts = await DB.list("posts");
  const ym = today().slice(0, 7);
  const album = posts.filter(p => p.kind === "thanks" && p.mode === "all" && key(new Date(p.created_at)).startsWith(ym));
  const old = draft?.kind === "birthday" ? draft : null; draft = null;
  const kind = select([["capsule","타임캡슐 편지 (1년 뒤 열림)"],["birthday","생일 롤링페이퍼 (생일에 열림)"]], old ? "birthday" : null);
  const to = select(others().map(m => [m.id, m.emoji + " " + m.name]), old?.target);
  const body = h("textarea", { placeholder: "편지 쓰기", maxlength: 4000 });
  const letters = posts.filter(p => p.kind === "capsule" || p.kind === "birthday");
  const size = select([["16","보통 글씨"],["19","큰 글씨"],["22","아주 큰 글씨"]], localStorage.getItem("size") || "16");
  size.onchange = () => { try { localStorage.setItem("size", size.value); } catch {} applySize(size.value); };
  return [h("h1", {}, "추억"),
    card("album", head(+ym.slice(5) + "월 가족 앨범"), album.length ? album.map(p => h("figure", {}, p.photo ? photo("shared", p.photo) : null, h("figcaption", {}, who(p.author).name + " · " + p.body))) : h("p", { class: "muted" }, "이번 달 좋았던 거를 올리면 여기 한 장에 모여요."), btn("앨범 인쇄·PDF", () => print(), "btn ghost")),
    card("", head("편지 남기기"), kind, to, body, btn("봉투에 넣기", async () => {
      if (!body.value.trim() || !to.value) return;
      try { await DB.add("posts", { kind: kind.value, target: to.value, body: body.value.trim() }); } catch { return toast("받는 사람의 생일이 등록돼 있는지 확인해 주세요."); }
      toast("봉투에 넣었어요 💌"); render();
    })),
    letters.map(p => { const shut = new Date(p.visible_at) > new Date(); return card(shut ? "wait" : "", head(KINDS[p.kind] + " · " + who(p.author).name + " → " + who(p.target).name, shut ? new Date(p.visible_at).toLocaleDateString("ko-KR") + " 열림" : "열림"), h("div", { class: "body" }, p.body)); }),
    card("", head("설정"), size,
      btn("공유칸·추억 내려받기 (백업)", async () => {
        const data = {}; for (const t of ["members","posts","replies","coupons","answers","weather","allowance","events"]) data[t] = await DB.list(t);
        const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: "우리집일기장_백업_" + today() + ".json" }); a.click();
      }, "btn ghost"),
      DB.demo ? null : btn("로그아웃", async () => { await DB.signOut(); diaryKey = null; loginView(false); }, "btn ghost"))];
}

const VIEWS = { home: homeView, cal: calendarView, diary: diaryView, family: familyView, memory: memoryView };
let turn = 0;
async function render() {
  const n = ++turn, shown = tab;
  try {
    members = await DB.list("members"); // 새로 가입한 가족이 바로 보이게 매번 다시 읽는다
    const nodes = await VIEWS[shown]();
    if (n !== turn) return;
    const y = scrollY;
    $("#view").replaceChildren(...(DB.demo ? [h("p", { class: "demo" }, "예시 모드 · 서버를 연결하기 전이라 새로 열면 사라져요")] : []), ...nodes.flat(9).filter(Boolean));
    scrollTo(0, y);
  } catch (x) { console.error(x); toast("불러오지 못했어요. 인터넷을 확인해 주세요."); }
  $("nav").hidden = false;
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
}
const applySize = s => document.documentElement.style.fontSize = s + "px";

async function start() {
  me = await DB.uid();
  if (!me) return loginView(false);
  members = await DB.list("members");
  if (!members.some(m => m.id === me)) return loginView(true);
  render();
}
// 카카오톡·인스타 안에서 열면 알림과 홈 화면 추가가 안 되므로 알려 준다
const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|Line\//i.exec(navigator.userAgent);
if (inApp) {
  const how = h("p", { hidden: true }, /KAKAOTALK/i.test(inApp[0]) ? "오른쪽 아래 ⋯ 를 누르고 '다른 브라우저로 열기'를 골라 주세요." : "오른쪽 위 ⋯ 를 누르고 '외부 브라우저에서 열기'를 골라 주세요.", h("br"), "처음 한 번은 아이디·비밀번호로 다시 들어가야 해요.");
  document.body.prepend(h("button", { type: "button", class: "inapp", onclick: () => how.hidden = !how.hidden }, "사파리로 열어야 알림과 홈 화면 추가가 돼요 (누르면 방법)", how));
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => { tab = b.dataset.tab; scrollTo(0, 0); render(); });
try { applySize(localStorage.getItem("size") || 16); } catch {}
start().catch(x => { console.error(x); toast("서버에 연결하지 못했어요."); });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
