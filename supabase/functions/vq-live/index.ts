// vq-live: đọc bình luận livestream Facebook và đưa khách hợp lệ vào vòng quay.
// Secret cần đặt: FB_TOKEN (token của Fanpage, hoặc token quản trị nhiều Fanpage). Token không bao giờ gửi ra trình duyệt.
const env = (k: string) => Deno.env.get(k) || "";
const G = "https://graph.facebook.com/v21.0/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...CORS, "Content-Type": "application/json" } });
const SH = () => ({ "Content-Type": "application/json", apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}` });
// deno-lint-ignore no-explicit-any
type A = any;

async function rpc(fn: string, body: unknown) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${fn}`, { method: "POST", headers: SH(), body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Lỗi cơ sở dữ liệu " + r.status);
  return await r.json();
}
class FbErr extends Error { constructor(m: string, public code: number) { super(m); } }
async function fb(path: string, token: string, q: Record<string, string> = {}): Promise<A> {
  const u = new URL(G + path);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({ error: { message: "Facebook không trả lời", code: 0 } }));
  if (j.error) throw new FbErr(String(j.error.message || "lỗi Facebook"), +j.error.code || 0);
  return j;
}
type Page = { id: string; name: string; tk: string };
let pages: Page[] = [], pagesAt = 0;
async function getPages(): Promise<Page[]> {
  if (pages.length && Date.now() - pagesAt < 30 * 60e3) return pages;
  const t = env("FB_TOKEN"); let out: Page[] = [];
  try {
    const j = await fb("me/accounts", t, { fields: "id,name,access_token", limit: "100" });
    out = (j.data || []).filter((p: A) => p.access_token).map((p: A) => ({ id: p.id, name: p.name, tk: p.access_token }));
  } catch (e) { if (e instanceof FbErr && [190, 4, 17, 32, 613].includes(e.code)) throw e; }   // token của riêng 1 page: dùng nhánh dưới
  if (!out.length) { const m = await fb("me", t, { fields: "id,name" }); out = [{ id: m.id, name: m.name, tk: t }]; }
  pages = out; pagesAt = Date.now(); return out;
}
const norm = (x: string) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "");
const hasPhone = (x: string) => /(?:\+?84|0)[35789]\d{8}(?!\d)/.test(String(x || "").replace(/[.\-\s()]/g, ""));
const last = new Map<number, number>();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const b: A = await req.json().catch(() => ({}));
    if (!(await rpc("vq_ok", { p_token: String(b.token || "") }))) return J({ err: "AUTH" });
    if (!env("FB_TOKEN")) return J({ err: "Chưa kết nối Fanpage: cần đặt secret FB_TOKEN trên Supabase" });

    if (b.action === "pages") return J({ pages: (await getPages()).map(({ id, name }) => ({ id, name })) });
    if (b.action === "lives") {
      const p = (await getPages()).find((x) => x.id === String(b.page)); if (!p) return J({ err: "Không tìm thấy Fanpage" });
      const j = await fb(`${p.id}/live_videos`, p.tk, { fields: "id,title,status,creation_time", limit: "10" });
      return J({ lives: (j.data || []).map((v: A) => ({ id: v.id, title: v.title || "", status: v.status, t: v.creation_time })) });
    }
    if (b.action !== "poll") return J({ err: "Yêu cầu không hợp lệ" });

    const room = Number(b.room); if (!Number.isSafeInteger(room)) return J({ err: "Chương trình không hợp lệ" });
    if (Date.now() - (last.get(room) || 0) < 3000) return J({ skip: true });
    last.set(room, Date.now());
    const rr = await fetch(`${env("SUPABASE_URL")}/rest/v1/vq_room?id=eq.${room}&select=cfg,live`, { headers: SH() });
    if (!rr.ok) throw new Error("Lỗi cơ sở dữ liệu " + rr.status);
    const r = (await rr.json())[0]; if (!r || !r.live?.on) return J({ off: true });
    const { live, cfg } = r;
    if (!/^\d+(_\d+)?$/.test(live.id || "")) return J({ err: "Mã livestream không hợp lệ" });
    const p = (await getPages()).find((x) => x.id === live.page); if (!p) return J({ err: "Token không còn quyền với Fanpage này" });

    const since = Number(live.since) || 0, stop = since ? since - 60 : 0, key = norm(cfg.kw), once = cfg.once !== false;
    const got: A[] = []; let after = "", more = false;
    for (let i = 0; i < 20; i++) {
      const q: Record<string, string> = { filter: "stream", order: "reverse_chronological", live_filter: "no_filter", fields: "id,from{id,name},message,created_time", limit: "100" };
      if (after) q.after = after;
      const j = await fb(`${live.id}/comments`, p.tk, q), d = j.data || [];
      got.push(...d);
      const old = d.length ? Date.parse(d[d.length - 1].created_time) / 1000 : 0;
      after = j.paging?.next ? j.paging?.cursors?.after || "" : "";
      if (!after || !d.length || old < stop) { after = ""; break; }
    }
    more = !!after;
    let noname = 0, max = since; const rows: A[] = [];
    for (const c of got.reverse()) {
      const ts = Math.floor(Date.parse(c.created_time) / 1000); max = Math.max(max, ts);
      if (ts < stop || c.from?.id === p.id) continue;
      const msg = String(c.message || "");
      if (key && !norm(msg).includes(key)) continue;
      if (cfg.phone && !hasPhone(msg)) continue;
      if (!c.from?.name) { noname++; continue; }
      rows.push({ n: c.from.name, uid: once ? "u" + c.from.id : "c" + c.id, cid: c.id, msg, ts });
    }
    const added = await rpc("vq_ingest", { p_room: room, p_rows: rows, p_live: live.id, p_since: max });
    return J({ read: got.length, valid: rows.length, added, noname, more });
  } catch (e) {
    if (e instanceof FbErr) {
      if (e.code === 190) { pages = []; return J({ err: "Token Facebook hết hạn hoặc không đúng, cần đặt lại FB_TOKEN" }); }
      if ([4, 17, 32, 613, 80001].includes(e.code)) return J({ err: "Facebook tạm giới hạn lượt đọc, hệ thống sẽ tự thử lại", wait: 60 });
      if ([10, 200].includes(e.code)) return J({ err: "Token thiếu quyền đọc bình luận (pages_read_engagement, pages_read_user_content)" });
      return J({ err: "Facebook: " + e.message });
    }
    console.error(e); return J({ err: "Máy chủ gặp lỗi, sẽ tự thử lại" });
  }
});
