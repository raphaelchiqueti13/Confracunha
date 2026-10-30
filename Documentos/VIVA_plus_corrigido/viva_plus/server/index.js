import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { db } from "./db.js";

const app = express();
const PORT = Number(process.env.PORT || 3001);
const isProduction = process.env.NODE_ENV === "production";
const JWT_SECRET = process.env.JWT_SECRET || "";
if (isProduction && (JWT_SECRET.length < 32 || /coloque_aqui|troque-por|change-me|development-only/i.test(JWT_SECRET))) {
  throw new Error("Em produção, configure JWT_SECRET com pelo menos 32 caracteres aleatórios e não use o valor de exemplo.");
}
if (!isProduction && JWT_SECRET.length < 32) {
  console.warn("[AVISO] JWT_SECRET ausente/curto. Defina um segredo aleatório no .env; não use este modo em produção.");
}
const signingSecret = JWT_SECRET || "local-development-only-secret-do-not-deploy-2026";
const here = path.dirname(fileURLToPath(import.meta.url));

// Cabeçalhos básicos de segurança sem dependência adicional.
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (isProduction) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
});
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",").map(v => v.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origem não autorizada pela política CORS."));
  },
  methods: ["GET", "POST", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600
}));
app.use(express.json({ limit: "100kb", strict: true }));

// Limite simples em memória para reduzir tentativas automatizadas em endpoints sensíveis.
// Para múltiplas instâncias, substitua por um limitador compartilhado (ex.: Redis).
const attempts = new Map();
function rateLimit({ windowMs = 15 * 60 * 1000, max = 30 } = {}) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || now - entry.startedAt >= windowMs) entry = { startedAt: now, count: 0 };
    entry.count += 1;
    attempts.set(key, entry);
    if (attempts.size > 5000) {
      for (const [k, v] of attempts) if (now - v.startedAt >= windowMs) attempts.delete(k);
    }
    if (entry.count > max) return res.status(429).json({ error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." });
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - entry.count)));
    next();
  };
}
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 12 });
const qrLimiter = rateLimit({ windowMs: 60 * 1000, max: 30 });
const validBloodTypes = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const isoDate = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const today = () => new Date().toISOString().slice(0, 10);
const safeUser = u => ({
  id: u.id, name: u.name, email: u.email, role: u.role,
  bloodType: u.blood_type, bloodTypeVerified: Boolean(u.blood_type_verified),
  region: u.region, lastDonationDate: u.last_donation_date,
  notificationCampaigns: Boolean(u.notification_campaigns),
  notificationEligibility: Boolean(u.notification_eligibility),
  phone: u.phone || "", birthDate: u.birth_date || "", city: u.city || "",
  accessibilityLibras: Boolean(u.accessibility_libras), profileCompleted: Boolean(u.profile_completed)
});
const tokenFor = u => jwt.sign({ id: u.id, role: u.role }, signingSecret, { expiresIn: "8h", issuer: "viva-plus", audience: "viva-plus-web" });
function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  try {
    if (!token) throw new Error("missing");
    req.auth = jwt.verify(token, signingSecret, { issuer: "viva-plus", audience: "viva-plus-web" });
    req.user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.auth.id);
    if (!req.user) throw new Error("missing user");
    next();
  } catch {
    res.status(401).json({ error: "Sessão inválida ou expirada. Entre novamente." });
  }
}
const only = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: "Acesso não autorizado." });
  next();
};
const audit = (actor, action, type, id = null) => db.prepare(
  "INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)"
).run(actor || null, action, type, id);

app.get("/api/health", (_req, res) => res.json({ ok: true, app: "VIVA+", database: "SQLite", mode: isProduction ? "production" : "development" }));

app.post("/api/auth/register", authLimiter, (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const bloodType = String(req.body?.bloodType || "");
  const phone = String(req.body?.phone || "").trim();
  const birthDate = String(req.body?.birthDate || "");
  const city = String(req.body?.city || "").trim();
  const region = String(req.body?.region || "").trim();
  const accessibilityLibras = req.body?.accessibilityLibras ? 1 : 0;
  if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Informe nome (2–120 caracteres), e-mail válido e senha de 8 a 128 caracteres." });
  }
  if (bloodType && !validBloodTypes.includes(bloodType)) return res.status(400).json({ error: "Selecione um tipo sanguíneo válido ou deixe o campo sem resposta." });
  if (birthDate && (!isoDate(birthDate) || birthDate > today())) return res.status(400).json({ error: "Informe uma data de nascimento válida." });
  if (phone.length > 40 || city.length > 100 || region.length > 100) return res.status(400).json({ error: "Confira os limites dos campos de contato e localização." });
  try {
    const hash = bcrypt.hashSync(password, 12);
    const result = db.prepare(`INSERT INTO users
      (name,email,password_hash,role,blood_type,blood_type_verified,phone,birth_date,city,region,accessibility_libras,profile_completed)
      VALUES (?,?,?,'donor',?,0,?,?,?,?,?,1)`)
      .run(name, email, hash, bloodType || null, phone || null, birthDate || null, city || null, region || null, accessibilityLibras);
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(result.lastInsertRowid);
    audit(user.id, "register", "user", user.id);
    res.status(201).json({ token: tokenFor(user), user: safeUser(user) });
  } catch (e) {
    if (e.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "Este e-mail já está cadastrado." });
    console.error("Falha ao criar conta:", e.message);
    res.status(500).json({ error: "Não foi possível criar a conta." });
  }
});

app.post("/api/auth/login", authLimiter, (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password || email.length > 254 || password.length > 128) return res.status(400).json({ error: "Informe e-mail e senha." });
  const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return res.status(401).json({ error: "E-mail ou senha incorretos." });
  audit(user.id, "login", "user", user.id);
  res.setHeader("Cache-Control", "no-store");
  res.json({ token: tokenFor(user), user: safeUser(user) });
});

app.get("/api/me", auth, (req, res) => { res.setHeader("Cache-Control", "no-store"); res.json({ user: safeUser(req.user) }); });

app.post("/api/wallet-qr/verify", qrLimiter, (req, res) => {
  try {
    const payload = jwt.verify(String(req.body?.token || ""), signingSecret, { issuer: "viva-wallet", audience: "viva-wallet-check" });
    if (payload.purpose !== "viva-wallet-check" || !payload.sub) return res.status(400).json({ valid: false, error: "QR inválido." });
    const donor = db.prepare("SELECT id,name,role FROM users WHERE id=?").get(Number(payload.sub));
    if (!donor || donor.role !== "donor") return res.status(404).json({ valid: false, error: "Carteira não encontrada." });
    res.setHeader("Cache-Control", "no-store");
    res.json({ valid: true, donor: { id: donor.id, name: donor.name }, expiresAt: new Date(payload.exp * 1000).toISOString(), demo: true });
  } catch { res.status(401).json({ valid: false, error: "QR expirado ou inválido. Solicite um novo código." }); }
});
app.get("/api/me/wallet-qr", auth, async (req, res) => {
  try {
    const now = Math.floor(Date.now() / 1000);
    const payload = { purpose: "viva-wallet-check", sub: String(req.user.id), jti: crypto.randomUUID() };
    const signed = jwt.sign(payload, signingSecret, { expiresIn: 20, issuer: "viva-wallet", audience: "viva-wallet-check" });
    const decoded = jwt.decode(signed);
    const qrData = JSON.stringify({ type: "VIVA_WALLET", token: signed, expiresAt: new Date(decoded.exp * 1000).toISOString() });
    const image = await QRCode.toDataURL(qrData, { errorCorrectionLevel: "M", margin: 1, width: 220, color: { dark: "#351018", light: "#ffffff" } });
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.json({ image, expiresAt: new Date(decoded.exp * 1000).toISOString(), refreshIn: 20 });
  } catch (error) { console.error("Falha ao gerar QR:", error.message); res.status(500).json({ error: "Não foi possível gerar o QR dinâmico." }); }
});

app.patch("/api/me/preferences", auth, (req, res) => {
  const campaigns = req.body?.notificationCampaigns == null ? req.user.notification_campaigns : Number(Boolean(req.body.notificationCampaigns));
  const eligibility = req.body?.notificationEligibility == null ? req.user.notification_eligibility : Number(Boolean(req.body.notificationEligibility));
  db.prepare("UPDATE users SET notification_campaigns=?, notification_eligibility=? WHERE id=?").run(campaigns, eligibility, req.user.id);
  audit(req.user.id, "update_preferences", "user", req.user.id);
  res.json({ user: safeUser(db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id)) });
});

app.get("/api/dashboard", auth, (req, res) => {
  const userId = req.user.id;
  const donations = db.prepare(`SELECT d.id,d.donation_date AS date,d.status,h.name AS hemocenter
    FROM donation_records d LEFT JOIN users h ON h.id=d.hemocenter_id
    WHERE d.user_id=? ORDER BY d.donation_date DESC`).all(userId);
  const count = donations.filter(d => d.status === "validated").length;
  const level = count >= 10 ? "Diamante" : count >= 5 ? "Ouro" : count >= 3 ? "Prata" : count >= 1 ? "Bronze" : "Iniciante";
  const next = count >= 10 ? 10 : count >= 5 ? 10 : count >= 3 ? 5 : count >= 1 ? 3 : 1;
  const appointments = db.prepare(`SELECT a.id,a.appointment_date AS date,a.appointment_time AS time,a.status,
    h.name AS hemocenter,h.address,h.region FROM appointments a JOIN hemocenters h ON h.id=a.hemocenter_id
    WHERE a.user_id=? ORDER BY a.appointment_date,a.appointment_time`).all(userId);
  res.setHeader("Cache-Control", "no-store");
  res.json({ donations, donationCount: count, level, nextLevelAt: next, appointments });
});

app.get("/api/hemocenters", (_req, res) => {
  res.json(db.prepare("SELECT id,name,region,address,city,state,phone,opening_hours FROM hemocenters WHERE active=1 ORDER BY name").all());
});
app.get("/api/campaigns", auth, (req, res) => {
  const rows = db.prepare(`SELECT c.id,c.title,c.description,c.blood_type AS bloodType,c.region,
    c.start_date AS startDate,c.end_date AS endDate,h.name AS hemocenter
    FROM campaigns c LEFT JOIN hemocenters h ON h.id=c.hemocenter_id
    WHERE c.status='active' AND date(c.end_date)>=date('now')
    AND (c.region='Nacional' OR c.region=? OR c.region='Outra região')
    ORDER BY c.start_date`).all(req.user.region || "Centro");
  res.json(rows);
});
app.post("/api/appointments", auth, (req, res) => {
  const hemocenterId = Number(req.body?.hemocenterId);
  const date = String(req.body?.date || "");
  const time = String(req.body?.time || "");
  if (!Number.isInteger(hemocenterId) || !isoDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return res.status(400).json({ error: "Informe hemocentro, data e horário válidos." });
  if (date < today()) return res.status(400).json({ error: "Escolha uma data futura." });
  const center = db.prepare("SELECT id FROM hemocenters WHERE id=? AND active=1").get(hemocenterId);
  if (!center) return res.status(404).json({ error: "Hemocentro não encontrado." });
  const exists = db.prepare("SELECT id FROM appointments WHERE hemocenter_id=? AND appointment_date=? AND appointment_time=? AND status='confirmed'").get(hemocenterId, date, time);
  if (exists) return res.status(409).json({ error: "Este horário já está reservado no protótipo. Escolha outro." });
  const result = db.prepare("INSERT INTO appointments (user_id,hemocenter_id,appointment_date,appointment_time) VALUES (?,?,?,?)").run(req.user.id, hemocenterId, date, time);
  audit(req.user.id, "create_appointment", "appointment", result.lastInsertRowid);
  res.status(201).json({ id: result.lastInsertRowid, message: "Agendamento registrado no protótipo." });
});
app.patch("/api/appointments/:id/cancel", auth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Identificador de agendamento inválido." });
  const appt = db.prepare("SELECT * FROM appointments WHERE id=?").get(id);
  if (!appt) return res.status(404).json({ error: "Agendamento não encontrado." });
  if (appt.user_id !== req.user.id && !["admin", "hemocenter"].includes(req.user.role)) return res.status(403).json({ error: "Acesso não autorizado." });
  if (appt.status !== "confirmed") return res.status(400).json({ error: "Este agendamento não pode ser cancelado." });
  db.prepare("UPDATE appointments SET status='cancelled' WHERE id=?").run(appt.id);
  audit(req.user.id, "cancel_appointment", "appointment", appt.id);
  res.json({ message: "Agendamento cancelado." });
});

app.get("/api/institution/summary", auth, only("hemocenter", "admin"), (_req, res) => {
  const donations = db.prepare("SELECT COUNT(*) AS total FROM donation_records WHERE status='validated'").get().total;
  const donors = db.prepare("SELECT COUNT(DISTINCT user_id) AS total FROM donation_records WHERE status='validated'").get().total;
  const appointments = db.prepare("SELECT COUNT(*) AS total FROM appointments WHERE status='confirmed'").get().total;
  const campaigns = db.prepare("SELECT COUNT(*) AS total FROM campaigns WHERE status='active'").get().total;
  res.json({ donations, donors, appointments, campaigns, demo: true });
});
app.post("/api/institution/donations", auth, only("hemocenter", "admin"), (req, res) => {
  const userId = Number(req.body?.userId);
  const date = String(req.body?.date || "");
  if (!Number.isSafeInteger(userId) || userId < 1 || !isoDate(date) || date > today()) return res.status(400).json({ error: "Informe ID do usuário e uma data de doação válida, não futura." });
  const donor = db.prepare("SELECT id FROM users WHERE id=? AND role='donor'").get(userId);
  if (!donor) return res.status(404).json({ error: "Doador não encontrado." });
  const duplicate = db.prepare("SELECT id FROM donation_records WHERE user_id=? AND donation_date=? AND status='validated'").get(userId, date);
  if (duplicate) return res.status(409).json({ error: "Já existe uma doação validada para esse doador nesta data." });
  const result = db.prepare("INSERT INTO donation_records (user_id,hemocenter_id,donation_date,status,validated_at) VALUES (?,?,?,'validated',CURRENT_TIMESTAMP)").run(userId, req.user.id, date);
  db.prepare("UPDATE users SET last_donation_date=? WHERE id=?").run(date, userId);
  audit(req.user.id, "validate_donation", "donation", result.lastInsertRowid);
  res.status(201).json({ id: result.lastInsertRowid, message: "Doação validada pelo perfil institucional." });
});
app.get("/api/institution/donors", auth, only("hemocenter", "admin"), (_req, res) => {
  res.json(db.prepare("SELECT id,name,email,role,region,last_donation_date AS lastDonationDate FROM users WHERE role='donor' ORDER BY name LIMIT 200").all());
});
app.post("/api/institution/campaigns", auth, only("hemocenter", "admin"), (req, res) => {
  const title = String(req.body?.title || "").trim();
  const description = String(req.body?.description || "").trim();
  const bloodType = String(req.body?.bloodType || "");
  const region = String(req.body?.region || "").trim();
  const startDate = String(req.body?.startDate || "");
  const endDate = String(req.body?.endDate || "");
  const hemocenterId = req.body?.hemocenterId ? Number(req.body.hemocenterId) : null;
  if (title.length < 3 || title.length > 120 || description.length < 5 || description.length > 2000 || !region || region.length > 100 || !isoDate(startDate) || !isoDate(endDate) || endDate < startDate) {
    return res.status(400).json({ error: "Preencha título (3–120 caracteres), descrição (5–2000), região e um período válido." });
  }
  if (bloodType && !validBloodTypes.includes(bloodType)) return res.status(400).json({ error: "Tipo sanguíneo inválido." });
  if (hemocenterId !== null && (!Number.isSafeInteger(hemocenterId) || !db.prepare("SELECT id FROM hemocenters WHERE id=? AND active=1").get(hemocenterId))) return res.status(400).json({ error: "Hemocentro associado inválido." });
  const result = db.prepare(`INSERT INTO campaigns (title,description,blood_type,region,start_date,end_date,hemocenter_id) VALUES (?,?,?,?,?,?,?)`)
    .run(title, description, bloodType || null, region, startDate, endDate, hemocenterId);
  audit(req.user.id, "create_campaign", "campaign", result.lastInsertRowid);
  res.status(201).json({ id: result.lastInsertRowid, message: "Campanha criada." });
});

// Rotas de API inexistentes retornam JSON em vez de uma página HTML genérica.
app.use("/api", (_req, res) => res.status(404).json({ error: "Rota da API não encontrada." }));

// Em produção, o servidor também entrega o build do Vite; em desenvolvimento o Vite faz o proxy de /api.
if (isProduction) {
  const dist = path.resolve(here, "../dist");
  app.use(express.static(dist, { index: false, maxAge: "1h" }));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(dist, "index.html"), error => { if (error) next(error); });
  });
}
app.use((err, _req, res, _next) => {
  if (res.headersSent) return;
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "JSON inválido na solicitação." });
  if (err?.message === "Origem não autorizada pela política CORS.") return res.status(403).json({ error: err.message });
  console.error("Erro de API:", err?.message || err);
  res.status(500).json({ error: "Erro interno. Tente novamente." });
});
app.listen(PORT, () => console.log(`VIVA+ API rodando em http://localhost:${PORT} (${isProduction ? "produção" : "desenvolvimento"})`));
