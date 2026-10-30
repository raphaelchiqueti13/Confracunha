import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check,
  ChevronDown, ChevronRight, CircleHelp, Clock3, Droplet, Heart, HeartPulse,
  Home, LogIn, MapPin, Menu, ShieldCheck, Sparkles, Users, X, QrCode, Award,
  Building2, BarChart3, HandHeart, LogOut, Settings, LockKeyhole, Sun, Moon, Accessibility, Type, Contrast, Eye, RotateCcw
} from "lucide-react";
import { api, clearSession, getSavedUser, getToken, setSession } from "./api";
import "./style.css";

const fmtDate = (s) => s ? new Date(`${s}T12:00:00`).toLocaleDateString("pt-BR") : "Não informado";
const today = (() => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); })();
const bloodTypes = ["A+","A-","B+","B-","AB+","AB-","O+","O-"];
const levels = [
  { name: "Bronze", count: 1, color: "#b77948", text: "Primeira doação validada" },
  { name: "Prata", count: 3, color: "#8895a7", text: "3 doações validadas" },
  { name: "Ouro", count: 5, color: "#d6a83e", text: "5 doações validadas" },
  { name: "Diamante", count: 10, color: "#5b9fa6", text: "10 doações validadas" }
];
function App() {
  const [user, setUser] = useState(getSavedUser());
  const [page, setPage] = useState("inicio");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modal, setModal] = useState("");
  const [toast, setToast] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "", bloodType: "", phone: "", birthDate: "", city: "", region: "", accessibilityLibras: false });
  const [dashboard, setDashboard] = useState({ donations: [], donationCount: 0, level: "Iniciante", nextLevelAt: 1, appointments: [] });
  const [centers, setCenters] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [summary, setSummary] = useState(null);
  const [donors, setDonors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [apptForm, setApptForm] = useState({ hemocenterId: "", date: "", time: "09:00" });
  const [campaignForm, setCampaignForm] = useState({ title: "", description: "", bloodType: "", region: "Nacional", startDate: today, endDate: today, hemocenterId: "" });
  const [donationForm, setDonationForm] = useState({ userId: "", date: today });
  const [search, setSearch] = useState("");
  const [preferences, setPreferences] = useState({ notificationCampaigns: true, notificationEligibility: true });
  const [theme, setTheme] = useState(() => localStorage.getItem("viva_theme") || "light");
  const [fontScale, setFontScale] = useState(() => localStorage.getItem("viva_font_scale") || "100");
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem("viva_high_contrast") === "true");
  const [reduceMotion, setReduceMotion] = useState(() => {
    const saved = localStorage.getItem("viva_reduce_motion");
    return saved === null ? window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false : saved === "true";
  });
  const [underlineLinks, setUnderlineLinks] = useState(() => localStorage.getItem("viva_underline_links") === "true");

  const notify = (msg) => { setToast(msg); window.setTimeout(() => setToast(""), 3500); };
  async function loadData(activeUser = user) {
    try {
      const c = await api("/hemocenters"); setCenters(c);
      if (getToken()) {
        const d = await api("/dashboard"); setDashboard(d);
        setPreferences({ notificationCampaigns: activeUser?.notificationCampaigns ?? true, notificationEligibility: activeUser?.notificationEligibility ?? true });
        const cs = await api("/campaigns"); setCampaigns(cs);
        if (["admin","hemocenter"].includes(activeUser?.role)) {
          const [s, ds] = await Promise.all([api("/institution/summary"), api("/institution/donors")]);
          setSummary(s); setDonors(ds);
        }
      }
    } catch (e) { if (/Sessão inválida/.test(e.message)) { clearSession(); setUser(null); } }
  }
  useEffect(() => { loadData(user); }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.fontScale = fontScale;
    root.dataset.highContrast = String(highContrast);
    root.dataset.reduceMotion = String(reduceMotion);
    root.dataset.underlineLinks = String(underlineLinks);
    localStorage.setItem("viva_theme", theme);
    localStorage.setItem("viva_font_scale", fontScale);
    localStorage.setItem("viva_high_contrast", String(highContrast));
    localStorage.setItem("viva_reduce_motion", String(reduceMotion));
    localStorage.setItem("viva_underline_links", String(underlineLinks));
  }, [theme, fontScale, highContrast, reduceMotion, underlineLinks]);
  useEffect(() => {
    const handleShortcut = (event) => {
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        setModal(current => current === "accessibility" ? "" : "accessibility");
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  async function submitAuth(e) {
    e.preventDefault(); setBusy(true);
    try {
      const result = await api(authMode === "login" ? "/auth/login" : "/auth/register", { method: "POST", body: JSON.stringify(authForm) });
      setSession(result.token, result.user); setUser(result.user); setPage("inicio"); setModal("");
      await loadData(result.user); notify(`Bem-vindo${result.user.name ? ", " + result.user.name.split(" ")[0] : ""}!`);
    } catch (e) { notify(e.message); }
    finally { setBusy(false); }
  }
  function logout() { clearSession(); setUser(null); setPage("inicio"); setDashboard({ donations: [], donationCount: 0, level: "Iniciante", nextLevelAt: 1, appointments: [] }); setSummary(null); notify("Você saiu da sua conta."); }
  function go(next) { setPage(next); setMobileOpen(false); if (next === "agendar") setModal("appointment"); }
  async function book(e) {
    e.preventDefault(); setBusy(true);
    try {
      await api("/appointments", { method: "POST", body: JSON.stringify(apptForm) });
      await loadData(); setModal(""); notify("Agendamento registrado no protótipo. Confirme os detalhes com o hemocentro.");
    } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function cancelAppointment(id) {
    try { await api(`/appointments/${id}/cancel`, { method: "PATCH" }); await loadData(); notify("Agendamento cancelado."); }
    catch(e) { notify(e.message); }
  }
  async function savePreferences(e) {
    e.preventDefault();
    try {
      const r = await api("/me/preferences", { method:"PATCH", body: JSON.stringify(preferences) });
      setUser(r.user); setSession(getToken(),r.user); notify("Preferências atualizadas.");
    } catch(e) { notify(e.message); }
  }
  async function createCampaign(e) {
    e.preventDefault(); setBusy(true);
    try { await api("/institution/campaigns",{method:"POST",body:JSON.stringify(campaignForm)}); await loadData(); notify("Campanha criada."); setCampaignForm({...campaignForm,title:"",description:""}); }
    catch(e) { notify(e.message); } finally { setBusy(false); }
  }
  async function validateDonation(e) {
    e.preventDefault(); setBusy(true);
    try { await api("/institution/donations",{method:"POST",body:JSON.stringify(donationForm)}); await loadData(); notify("Doação validada."); }
    catch(e) { notify(e.message); } finally { setBusy(false); }
  }

  const nav = [
    { id:"inicio", label:"Visão geral", icon:Home },
    { id:"carteira", label:"Minha carteira", icon:QrCode },
    { id:"campanhas", label:"Campanhas", icon:HeartPulse },
    { id:"hemocentros", label:"Hemocentros", icon:MapPin },
    { id:"agendamentos", label:"Agendamentos", icon:CalendarDays },
    { id:"selos", label:"Meus selos", icon:Award },
  ];
  const filteredCenters = centers.filter(c => `${c.name} ${c.region} ${c.address}`.toLowerCase().includes(search.toLowerCase()));
  const count = dashboard.donationCount || 0;
  const nextLevel = levels.find(l => count < l.count) || null;
  const progress = nextLevel ? Math.min(100, count / nextLevel.count * 100) : 100;

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Pular para o conteúdo principal</a>
    <button className="libras-shortcut" type="button" onClick={()=>{const widget=document.querySelector(".vpw-settings-button, [vw-access-button]"); if(widget) widget.click(); else notify("O tradutor de Libras está carregando. Verifique sua conexão com a internet.");}} aria-label="Abrir tradutor de Libras">Libras <span aria-hidden="true">🤟</span></button>
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <button className="brand" type="button" onClick={() => go("inicio")}><span className="brand-mark"><Droplet size={23} fill="currentColor"/></span><span>VIVA<span className="brand-plus">+</span><small>CARTEIRA DO DOADOR</small></span></button>
      <div className="side-label">MENU PRINCIPAL</div>
      <nav>{nav.map(n => <button key={n.id} className={`nav-item ${page===n.id ? "active" : ""}`} aria-current={page===n.id ? "page" : undefined} onClick={() => go(n.id)}><n.icon size={18}/><span>{n.label}</span>{page===n.id && <ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
      {user && ["admin","hemocenter"].includes(user.role) && <><div className="side-label side-label-spaced">INSTITUCIONAL</div><button className={`nav-item ${page==="institucional"?"active":""}`} onClick={()=>go("institucional")}><BarChart3 size={18}/><span>Painel institucional</span></button></>}
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon"><Heart size={17}/></span><strong>Uma doação pode salvar até 4 vidas.</strong><p>Obrigado por fazer parte dessa corrente.</p><button onClick={() => setModal("about")}>Conheça o VIVA+ <ArrowRight size={14}/></button></div><div className="side-footer"><ShieldCheck size={14}/> Seus dados merecem cuidado</div></div>
    </aside>
    {mobileOpen && <div className="mobile-scrim" onClick={() => setMobileOpen(false)} />}
    <main className="main-area" id="main-content" tabIndex="-1">
      <header className="topbar">
        <button className="mobile-menu icon-button" onClick={() => setMobileOpen(!mobileOpen)} aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={mobileOpen}>{mobileOpen?<X/>:<Menu/>}</button>
        <div className="breadcrumb">VIVA+ <ChevronRight size={14}/> <span>{nav.find(n=>n.id===page)?.label || (page==="institucional"?"Painel institucional":"Configurações")}</span></div>
        <div className="top-actions"><span className="secure-chip"><ShieldCheck size={14}/> Ambiente demonstrativo</span>
          <button className="icon-button theme-switch" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-pressed={theme === "dark"} aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"} title={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}>{theme === "dark" ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <button className="btn btn-secondary accessibility-button" onClick={() => setModal("accessibility")} aria-haspopup="dialog"><Accessibility size={16}/><span>Acessibilidade</span></button>
          {user ? <><button className="icon-button notification" title="Notificações" onClick={()=>go("campanhas")}><Bell size={18}/><i/></button><button className="profile-button" onClick={()=>setModal("profile")}><span className="avatar">{user.name?.charAt(0).toUpperCase()}</span><span className="profile-text"><b>{user.name?.split(" ")[0]}</b><small>{user.role==="donor"?"Doador":user.role==="admin"?"Administrador":"Hemocentro"}</small></span><ChevronDown size={15}/></button></> : <button className="btn btn-primary btn-small" onClick={()=>{setAuthMode("login");setModal("auth")}}><LogIn size={16}/> Entrar</button>}
        </div>
      </header>
      <div className="page-content">
        {!user && <div className="demo-banner"><span><Sparkles size={17}/></span><div><b>Bem-vindo ao protótipo VIVA+</b><p>Explore as telas de demonstração. Crie uma conta para testar carteira, campanhas e agendamentos.</p></div><button onClick={()=>{setAuthMode("register");setModal("auth")}}>Criar conta <ArrowRight size={15}/></button></div>}
        {page==="inicio" && <HomePage user={user} dashboard={dashboard} count={count} nextLevel={nextLevel} progress={progress} campaigns={campaigns} centers={centers} onNavigate={go} onAuth={()=>{setAuthMode("register");setModal("auth")}} onBook={()=>user?setModal("appointment"):(setAuthMode("login"),setModal("auth"))} onOpenLibras={()=>{const widget=document.querySelector(".vpw-settings-button, [vw-access-button]"); if(widget) widget.click(); else notify("O tradutor VLibras está carregando. Verifique sua conexão com a internet.");}} onAccessibility={()=>setModal("accessibility")}/>}
        {page==="carteira" && <WalletPage user={user} dashboard={dashboard} count={count} onAuth={()=>{setAuthMode("login");setModal("auth")}}/>}
        {page==="campanhas" && <CampaignPage user={user} campaigns={campaigns} onAuth={()=>{setAuthMode("login");setModal("auth")}} onBook={()=>user?setModal("appointment"):(setAuthMode("login"),setModal("auth"))}/>}
        {page==="hemocentros" && <CentersPage centers={filteredCenters} search={search} setSearch={setSearch}/>}
        {page==="agendamentos" && <AppointmentsPage user={user} appointments={dashboard.appointments} onBook={()=>user?setModal("appointment"):(setAuthMode("login"),setModal("auth"))} onCancel={cancelAppointment}/>}
        {page==="selos" && <BadgesPage count={count}/>}
        {page==="institucional" && <InstitutionPage user={user} summary={summary} donors={donors} centers={centers} campaignForm={campaignForm} setCampaignForm={setCampaignForm} createCampaign={createCampaign} donationForm={donationForm} setDonationForm={setDonationForm} validateDonation={validateDonation} busy={busy}/>}
        {page==="configuracoes" && <SettingsPage user={user} preferences={preferences} setPreferences={setPreferences} onSubmit={savePreferences} onAuth={()=>{setAuthMode("login");setModal("auth")}}/>}
        <footer className="page-footer"><span>© 2026 VIVA+ · Tecnologia que transforma solidariedade em impacto.</span><span><LockKeyhole size={13}/> Privacidade em primeiro lugar</span></footer>
      </div>
    </main>
    {toast && <div className="toast" role="status" aria-live="polite" aria-atomic="true"><span><Check size={16}/></span>{toast}</div>}
    {modal==="accessibility" && <Modal title="Acessibilidade" subtitle="Personalize a leitura e a aparência do VIVA+. Atalho: Alt + Shift + A." onClose={()=>setModal("")}>
      <div className="a11y-settings">
        <section className="a11y-setting" aria-labelledby="a11y-theme-label">
          <div className="a11y-label-row"><Sun size={17}/><div><h3 id="a11y-theme-label">Aparência</h3><p>Escolha o tema mais confortável para você.</p></div></div>
          <div className="a11y-segmented" role="group" aria-label="Tema de cores">
            <button type="button" aria-pressed={theme==="light"} className={theme==="light"?"selected":""} onClick={()=>setTheme("light")}><Sun size={16}/> Claro</button>
            <button type="button" aria-pressed={theme==="dark"} className={theme==="dark"?"selected":""} onClick={()=>setTheme("dark")}><Moon size={16}/> Escuro</button>
          </div>
        </section>
        <section className="a11y-setting" aria-labelledby="a11y-font-label">
          <div className="a11y-label-row"><Type size={17}/><div><h3 id="a11y-font-label">Tamanho do texto</h3><p>Amplie os textos e controles da interface.</p></div></div>
          <div className="a11y-font-controls"><button type="button" className="font-step" disabled={fontScale==="100"} onClick={()=>setFontScale(v=>({"150":"125","125":"110","110":"100","100":"100"}[v]||"100"))} aria-label="Diminuir tamanho do texto">A−</button><output aria-live="polite">{fontScale}%</output><button type="button" className="font-step" disabled={fontScale==="150"} onClick={()=>setFontScale(v=>({"100":"110","110":"125","125":"150","150":"150"}[v]||"110"))} aria-label="Aumentar tamanho do texto">A+</button></div>
        </section>
        <section className="a11y-setting" aria-labelledby="a11y-visual-label">
          <div className="a11y-label-row"><Contrast size={17}/><div><h3 id="a11y-visual-label">Preferências visuais</h3><p>As escolhas são guardadas neste navegador.</p></div></div>
          <label className="a11y-toggle"><span><b>Alto contraste</b><small>Reforça bordas, textos e estados de foco.</small></span><input type="checkbox" checked={highContrast} onChange={e=>setHighContrast(e.target.checked)}/></label>
          <label className="a11y-toggle"><span><b>Reduzir animações</b><small>Minimiza transições e movimento na interface.</small></span><input type="checkbox" checked={reduceMotion} onChange={e=>setReduceMotion(e.target.checked)}/></label>
          <label className="a11y-toggle"><span><b>Sublinhar links</b><small>Ajuda a diferenciar links do texto comum.</small></span><input type="checkbox" checked={underlineLinks} onChange={e=>setUnderlineLinks(e.target.checked)}/></label>
        </section>
        <div className="a11y-help"><Eye size={16}/><p>Também é possível navegar usando a tecla Tab, ativar controles com Enter ou Espaço e usar um leitor de tela. O atalho <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>A</kbd> abre este painel.</p></div>
        <button className="btn btn-secondary btn-full" type="button" onClick={()=>{setTheme("light");setFontScale("100");setHighContrast(false);setReduceMotion(false);setUnderlineLinks(false);}}> <RotateCcw size={15}/> Restaurar preferências padrão</button>
      </div>
    </Modal>}
    {modal==="auth" && <Modal title={authMode==="login"?"Que bom ter você de volta":"Crie sua conta VIVA+"} subtitle={authMode==="login"?"Entre para acessar sua carteira digital.":"Comece sua jornada de solidariedade."} onClose={()=>setModal("")}>
      <form className="form-stack" onSubmit={submitAuth}>
        {authMode==="register" && <>
          <Field label="Nome completo"><input required minLength="2" autoComplete="name" placeholder="Nome e sobrenome" value={authForm.name} onChange={e=>setAuthForm({...authForm,name:e.target.value})}/></Field>
          <div className="form-row">
            <Field label="Data de nascimento"><input type="date" autoComplete="bday" max={today} value={authForm.birthDate} onChange={e=>setAuthForm({...authForm,birthDate:e.target.value})}/></Field>
            <Field label="Telefone (opcional)"><input type="tel" autoComplete="tel" placeholder="(11) 99999-9999" value={authForm.phone} onChange={e=>setAuthForm({...authForm,phone:e.target.value})}/></Field>
          </div>
          <Field label="Tipo sanguíneo (opcional)"><select value={authForm.bloodType} onChange={e=>setAuthForm({...authForm,bloodType:e.target.value})}><option value="">Não sei / prefiro não informar</option>{bloodTypes.map(t=><option key={t} value={t}>{t}</option>)}</select></Field>
          <p className="form-note"><ShieldCheck size={15}/> O tipo sanguíneo é autodeclarado no cadastro e não será exibido como validado até confirmação por instituição parceira.</p>
          <div className="form-row">
            <Field label="Cidade"><input autoComplete="address-level2" placeholder="Sua cidade" value={authForm.city} onChange={e=>setAuthForm({...authForm,city:e.target.value})}/></Field>
            <Field label="Região de atendimento"><select value={authForm.region} onChange={e=>setAuthForm({...authForm,region:e.target.value})}><option value="">Selecione</option>{["Centro","Zona Leste","Zona Norte","Zona Sul","Zona Oeste","Nacional","Outra região"].map(r=><option key={r}>{r}</option>)}</select></Field>
          </div>
          <label className="libras-consent"><input type="checkbox" checked={authForm.accessibilityLibras} onChange={e=>setAuthForm({...authForm,accessibilityLibras:e.target.checked})}/><span><b>Quero ativar o apoio em Libras</b><small>Você também poderá abrir o tradutor de Libras pelo botão de acessibilidade do site.</small></span></label>
        </>}
        <Field label="E-mail"><input required type="email" autoComplete="email" placeholder="voce@exemplo.com" value={authForm.email} onChange={e=>setAuthForm({...authForm,email:e.target.value})}/></Field>
        <Field label="Senha"><input required type="password" minLength="8" autoComplete={authMode==="login"?"current-password":"new-password"} placeholder="Mínimo de 8 caracteres" value={authForm.password} onChange={e=>setAuthForm({...authForm,password:e.target.value})}/></Field>
        <button className="btn btn-primary btn-full" disabled={busy}>{busy?"Aguarde…":authMode==="login"?"Entrar na minha conta":"Criar minha conta"} <ArrowRight size={16}/></button>
        <p className="switch-auth">{authMode==="login"?"Ainda não tem uma conta?":"Já tem uma conta?"} <button type="button" onClick={()=>setAuthMode(authMode==="login"?"register":"login")}>{authMode==="login"?"Cadastre-se":"Entrar"}</button></p>
      </form>
    </Modal>}
    {modal==="appointment" && <Modal title="Agendar doação" subtitle="Escolha a unidade e o horário desejado." onClose={()=>setModal("")}>
      {!user ? <div className="empty-state"><LockKeyhole/><p>Entre na sua conta para criar um agendamento.</p><button className="btn btn-primary" onClick={()=>{setModal("auth");setAuthMode("login")}}>Entrar</button></div> : <form className="form-stack" onSubmit={book}>
        <Field label="Hemocentro"><select required value={apptForm.hemocenterId} onChange={e=>setApptForm({...apptForm,hemocenterId:e.target.value})}><option value="">Selecione uma unidade</option>{centers.map(c=><option value={c.id} key={c.id}>{c.name} — {c.region}</option>)}</select></Field>
        <div className="form-row"><Field label="Data"><input type="date" required min={today} value={apptForm.date} onChange={e=>setApptForm({...apptForm,date:e.target.value})}/></Field><Field label="Horário"><select value={apptForm.time} onChange={e=>setApptForm({...apptForm,time:e.target.value})}>{["08:00","08:30","09:00","09:30","10:00","10:30","11:00","13:00","13:30","14:00","14:30","15:00"].map(t=><option key={t}>{t}</option>)}</select></Field></div>
        <p className="form-note"><CircleHelp size={15}/> Horários demonstrativos. O agendamento não garante aptidão para doar; a triagem é feita pela equipe de saúde no dia.</p>
        <button className="btn btn-primary btn-full" disabled={busy}>{busy?"Registrando…":"Confirmar agendamento"} <ArrowRight size={16}/></button>
      </form>}
    </Modal>}
    {modal==="profile" && <Modal title="Sua conta" subtitle="Informações de acesso e atalhos." onClose={()=>setModal("")}>
      <div className="profile-modal"><div className="avatar avatar-large">{user?.name?.charAt(0).toUpperCase()}</div><h3>{user?.name}</h3><p>{user?.email}</p><span className="role-tag">{user?.role==="donor"?"Doador":user?.role==="admin"?"Administrador":"Hemocentro"}</span></div>
      <button className="settings-link" onClick={()=>{setModal("");go("configuracoes")}}><Settings size={17}/> Preferências e notificações <ChevronRight size={16}/></button>
      <button className="settings-link logout-link" onClick={()=>{setModal("");logout()}}><LogOut size={17}/> Sair da conta <ChevronRight size={16}/></button>
    </Modal>}
    {modal==="about" && <Modal title="Tecnologia que transforma solidariedade" subtitle="Conheça a proposta VIVA+." onClose={()=>setModal("")}><p className="about-copy">O VIVA+ propõe uma infraestrutura digital para mobilizar, reconhecer e medir a participação cidadã em torno da doação de sangue. Reúne carteira digital, histórico validado por hemocentros, campanhas, agendamento e dados agregados para planejamento.</p><div className="about-points"><span><ShieldCheck/> Segurança e privacidade</span><span><Heart/> Reconhecimento sem recompensa financeira</span><span><Users/> Parceria com instituições de saúde</span></div><div className="notice-box">Este é um protótipo acadêmico. Hemocentros, horários, campanhas e indicadores são demonstrativos; não existe integração oficial ou benefício público ativo.</div></Modal>}
  </div>;
}

function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label>; }
function Modal({title,subtitle,onClose,children}) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = React.useId();
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    const first = dialog?.querySelector("button, input, select, textarea, [href], [tabindex]:not([tabindex='-1'])");
    first?.focus();
    const keyHandler = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onCloseRef.current(); }
      if (event.key === "Tab" && dialog) {
        const focusables = [...dialog.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex='-1'])")].filter(el => !el.hasAttribute("hidden"));
        if (!focusables.length) return;
        const firstEl = focusables[0], lastEl = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === firstEl) { event.preventDefault(); lastEl.focus(); }
        else if (!event.shiftKey && document.activeElement === lastEl) { event.preventDefault(); firstEl.focus(); }
      }
    };
    document.addEventListener("keydown", keyHandler);
    return () => { document.removeEventListener("keydown", keyHandler); previous?.focus?.(); };
  }, []);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal-card" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId}><button className="modal-close icon-button" onClick={onClose} aria-label="Fechar janela"><X size={19}/></button><div className="modal-head"><span className="modal-mark"><Droplet fill="currentColor"/></span><h2 id={titleId}>{title}</h2><p>{subtitle}</p></div>{children}</section></div>;
}

function HomePage({user,dashboard,count,nextLevel,progress,campaigns,centers,onNavigate,onAuth,onBook,onOpenLibras,onAccessibility}) {
  const [tab,setTab] = useState("semana");
  return <div className="page-stack">
    <section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> SUA SOLIDARIEDADE FAZ A DIFERENÇA</div><h1>{user?<>Olá, {user.name.split(" ")[0]} <span className="wave">✦</span></> : <>Cada gesto conta.<br/><span className="heading-muted">Cada vida importa.</span></>}</h1><p className="welcome-copy">{user?"Sua jornada de solidariedade está aqui. Acompanhe seu histórico e encontre novas formas de ajudar.":"Uma plataforma para conectar doadores, hemocentros e campanhas que salvam vidas."}</p><div className="hero-actions"><button className="btn btn-primary" onClick={onBook}><CalendarDays size={17}/> Agendar doação <ArrowRight size={16}/></button><button className="btn btn-secondary" onClick={()=>onNavigate("carteira")}>Minha carteira <ChevronRight size={16}/></button></div></div><div className="hero-art"><div className="hero-circle circle-one"/><div className="hero-circle circle-two"/><div className="hero-heart"><HeartPulse size={76} strokeWidth={1.3}/></div><div className="float-card float-top"><span className="float-icon"><Heart size={15} fill="currentColor"/></span><span><b>Um ato de amor</b><small>que faz a diferença</small></span></div><div className="float-card float-bottom"><span className="float-check"><Check size={16}/></span><span><b>Solidariedade em ação</b><small>Uma jornada, muitas vidas</small></span></div><div className="art-dot dot-one"/><div className="art-dot dot-two"/></div></section>
    <section className="inclusive-hub" aria-labelledby="inclusive-title">
      <div className="inclusive-copy">
        <span className="inclusive-kicker"><Accessibility size={15}/> VIVA+ PARA TODAS AS PESSOAS</span>
        <h2 id="inclusive-title">Acessibilidade que aproxima.</h2>
        <p>Use o tradutor VLibras para apoio em Libras ou personalize a leitura para navegar do seu jeito.</p>
        <div className="inclusive-actions">
          <button className="btn btn-primary" onClick={onOpenLibras}><span aria-hidden="true">🤟</span> Abrir tradutor de Libras <ArrowRight size={15}/></button>
          <button className="btn btn-secondary" onClick={onAccessibility}><Accessibility size={16}/> Personalizar acessibilidade</button>
        </div>
        <small className="inclusive-note">O VLibras precisa de internet. Tradução automática pode não abranger todo o conteúdo e não substitui intérprete humano em situações críticas.</small>
      </div>
      <div className="inclusive-tools" aria-label="Atalhos do VIVA+">
        <button className="inclusive-tool" onClick={()=>onNavigate("campanhas")}><span className="inclusive-tool-icon"><HeartPulse size={20}/></span><b>Explorar campanhas</b><small>Veja ações de mobilização</small><ArrowRight size={15}/></button>
        <button className="inclusive-tool" onClick={()=>onNavigate("hemocentros")}><span className="inclusive-tool-icon"><MapPin size={20}/></span><b>Encontrar unidades</b><small>Consulte hemocentros</small><ArrowRight size={15}/></button>
        <button className="inclusive-tool" onClick={()=>onNavigate("carteira")}><span className="inclusive-tool-icon"><QrCode size={20}/></span><b>Abrir minha carteira</b><small>Consulte sua identidade digital</small><ArrowRight size={15}/></button>
      </div>
    </section>
    <section className="stats-grid">
      <StatCard icon={Droplet} label="Doações validadas" value={user?count:"—"} detail={user?"No seu histórico":"Entre para acompanhar"} color="green"/>
      <StatCard icon={Award} label="Seu nível" value={user?dashboard.level:"—"} detail={user?"Reconhecimento cidadão":"Conquiste selos ao doar"} color="gold"/>
      <StatCard icon={CalendarDays} label="Agendamentos" value={user?dashboard.appointments.filter(a=>a.status==="confirmed").length:"—"} detail="Horários confirmados" color="blue"/>
      <StatCard icon={HeartPulse} label="Impacto potencial" value={user?`${count*4}`:"—"} detail="Vidas que podem ser ajudadas*" color="rose"/>
    </section>
    <section className="content-grid">
      <div className="panel progress-panel"><div className="panel-head"><div><span className="section-kicker">SUA JORNADA</span><h2>Seu próximo marco</h2></div><span className="icon-soft"><Award size={19}/></span></div>
        {user ? <><div className="level-track"><div className="level-emblem" style={{"--level-color":nextLevel?.color || "#5b9fa6"}}><Award size={28}/></div><div className="level-main"><div className="level-labels"><b>{dashboard.level}</b><span>{nextLevel?`${count} de ${nextLevel.count} doações`:"Nível máximo alcançado"}</span></div><div className="progress-bar"><div style={{width:`${progress}%`}}/></div><small>{nextLevel?`Mais ${nextLevel.count-count} ${nextLevel.count-count===1?"doação":"doações"} validada(s) para o próximo selo`:"Parabéns pela sua jornada!"}</small></div></div><div className="milestone-row">{levels.map((l,i)=><div className={`milestone ${count>=l.count?"earned":""}`} key={l.name}><span style={{"--level-color":l.color}}><Award size={17}/></span><small>{l.name}</small></div>)}</div></> : <div className="empty-inline"><div className="empty-illustration"><Award size={30}/></div><div><b>Construa sua jornada de doação</b><p>Crie sua conta para acompanhar doações validadas e desbloquear selos.</p><button className="text-link" onClick={onAuth}>Criar conta gratuita <ArrowRight size={14}/></button></div></div>}
      </div>
      <div className="panel campaign-panel"><div className="panel-head"><div><span className="section-kicker">MOBILIZAÇÃO</span><h2>Campanhas em destaque</h2></div><button className="text-link" onClick={()=>onNavigate("campanhas")}>Ver todas <ArrowRight size={14}/></button></div>
        {campaigns.length?campaigns.slice(0,2).map((c,i)=><CampaignMini key={c.id} campaign={c} index={i}/>):<div className="campaign-feature"><div className="campaign-symbol"><HeartPulse size={24}/></div><div><span className="campaign-status"><i/> {user?"SEM CAMPANHAS ATIVAS":"CONHEÇA O PROJETO"}</span><h3>{user?"Novas campanhas em breve":"Sua presença pode mudar tudo"}</h3><p>{user?"As campanhas disponíveis para sua região aparecerão aqui.":"Acompanhe campanhas e encontre uma unidade de coleta para planejar sua doação."}</p><button className="text-link" onClick={()=>onNavigate("hemocentros")}>Explorar unidades <ArrowRight size={14}/></button></div></div>}
      </div>
    </section>
    <section className="lower-grid"><div className="panel centers-panel"><div className="panel-head"><div><span className="section-kicker">PERTO DE VOCÊ</span><h2>Encontre um hemocentro</h2></div><span className="icon-soft"><MapPin size={18}/></span></div><div className="center-list">{centers.slice(0,3).map(c=><div className="center-row" key={c.id}><span className="center-pin"><MapPin size={17}/></span><div className="center-info"><b>{c.name}</b><small>{c.region} · {c.city}/{c.state}</small></div><ChevronRight size={16}/></div>)}</div><button className="btn btn-secondary btn-full" onClick={()=>onNavigate("hemocentros")}>Ver todas as unidades <ArrowRight size={15}/></button></div>
      <div className="panel impact-panel"><div className="impact-glow"/><div className="impact-content"><span className="impact-label"><Sparkles size={14}/> NOSSO PROPÓSITO</span><h2>Pequenos gestos.<br/>Grandes transformações.</h2><p>Uma doação de sangue pode ajudar até quatro pessoas. O VIVA+ existe para tornar a solidariedade mais simples, conectada e recorrente.</p><div className="impact-stat"><span><Heart size={17} fill="currentColor"/></span><b>Até 4 vidas</b><small>podem ser ajudadas por doação*</small></div><small className="disclaimer">*Estimativa informativa citada no documento conceitual, não resultado do VIVA+.</small></div><div className="impact-art"><HeartPulse size={100} strokeWidth={1}/></div></div>
    </section>
  </div>;
}
function StatCard({icon:Icon,label,value,detail,color}) { return <div className="stat-card"><span className={`stat-icon ${color}`}><Icon size={20}/></span><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div>; }
function CampaignMini({campaign,index}) { return <div className={`campaign-mini mini-${index}`}><span className="mini-icon"><Droplet size={19}/></span><div className="mini-copy"><span className="campaign-status"><i/> CAMPANHA ATIVA</span><h3>{campaign.title}</h3><p>{campaign.region} {campaign.bloodType?`· Tipo ${campaign.bloodType}`:""} </p></div><span className="mini-date">{fmtDate(campaign.endDate)}</span></div>; }

function PageHeading({eyebrow,title,description,action}) { return <div className="page-heading"><div><span className="section-kicker">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
function WalletPage({user,dashboard,count,onAuth}) {
  if(!user) return <><PageHeading eyebrow="SUA IDENTIDADE DIGITAL" title="Minha carteira" description="Sua jornada de solidariedade, em um só lugar."/><LockedPanel onAuth={onAuth}/></>;
  return <div className="page-stack"><PageHeading eyebrow="SUA IDENTIDADE DIGITAL" title="Minha carteira" description="Um resumo da sua jornada de doação, atualizado por registros validados." action={<button className="btn btn-secondary" onClick={()=>window.print()}>Imprimir carteira</button>}/><div className="wallet-layout"><div className="wallet-card"><div className="wallet-card-bg"><div className="wallet-orb orb-a"/><div className="wallet-orb orb-b"/></div><div className="wallet-top"><div className="wallet-brand"><Droplet fill="currentColor"/> VIVA<span>+</span></div><span className="wallet-status"><i/> CARTEIRA DIGITAL</span></div><div className="wallet-title">CARTEIRA NACIONAL DO DOADOR</div><div className="wallet-person"><div className="wallet-avatar">{user.name.charAt(0).toUpperCase()}</div><div><h2>{user.name}</h2><p>Membro VIVA+ · Desde {new Date().getFullYear()}</p></div></div><div className="wallet-data"><div><small>TIPO SANGUÍNEO</small><strong>{user.bloodTypeVerified?user.bloodType:"—"}</strong><em>{user.bloodTypeVerified?"Validado":"Ainda não validado"}</em></div><div><small>DOAÇÕES VALIDADAS</small><strong>{count.toString().padStart(2,"0")}</strong><em>Histórico institucional</em></div><div><small>NÍVEL ATUAL</small><strong className="wallet-level">{dashboard.level}</strong><em>Selo cidadão solidário</em></div></div><div className="wallet-bottom"><div><small>ÚLTIMA DOAÇÃO</small><b>{fmtDate(user.lastDonationDate)}</b></div><div className="wallet-qr"><DynamicWalletQR userId={user.id}/><small>VIVA+ ID {String(user.id).padStart(6,"0")}</small></div></div><div className="wallet-watermark">VIVA+</div></div><div className="wallet-side"><div className="panel wallet-info"><span className="icon-soft"><ShieldCheck/></span><h3>Uma carteira feita para você</h3><p>Consulte seu histórico e seu nível de reconhecimento. O tipo sanguíneo só aparece após validação por instituição parceira.</p><div className="info-divider"/><div className="info-line"><Check/> Histórico de doações validadas</div><div className="info-line"><Check/> Nível de reconhecimento automático</div><div className="info-line"><LockKeyhole/> Dados protegidos por perfil de acesso</div></div><div className="notice-box"><b>Importante</b><p>Esta carteira é demonstrativa e não substitui documento oficial, comprovante médico ou triagem clínica. O QR é dinâmico e expira a cada 20 segundos. Esta versão é um protótipo; a validação do token deve ser integrada ao sistema oficial da instituição antes de uso real.</p></div></div></div><div className="panel table-panel"><div className="panel-head"><div><span className="section-kicker">SEU REGISTRO</span><h2>Histórico de doações</h2></div><span className="table-count">{dashboard.donations.length} registro(s)</span></div>{dashboard.donations.length?<div className="table-wrap"><table><thead><tr><th>Data</th><th>Instituição</th><th>Status</th></tr></thead><tbody>{dashboard.donations.map(d=><tr key={d.id}><td>{fmtDate(d.date)}</td><td>{d.hemocenter||"Instituição parceira"}</td><td><span className={`status-pill ${d.status}`}>{d.status==="validated"?"Validada":d.status==="pending"?"Pendente":"Recusada"}</span></td></tr>)}</tbody></table></div>:<div className="empty-table"><Droplet size={26}/><b>Seu histórico está começando</b><p>As doações aparecem aqui depois de validadas por um hemocentro parceiro.</p></div>}</div></div>;
}
function DynamicWalletQR({userId}) {
  const [qr, setQr] = useState(null);
  const [seconds, setSeconds] = useState(20);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let refreshTimer;
    const refresh = async () => {
      try {
        const data = await api("/me/wallet-qr");
        if (!active) return;
        setQr(data.image); setSeconds(20); setError("");
        refreshTimer = window.setTimeout(refresh, 20000);
      } catch (e) { if (active) { setError("QR temporariamente indisponível"); refreshTimer = window.setTimeout(refresh, 5000); } }
    };
    refresh();
    const ticker = window.setInterval(() => setSeconds(v => v <= 1 ? 20 : v - 1), 1000);
    return () => { active = false; window.clearTimeout(refreshTimer); window.clearInterval(ticker); };
  }, [userId]);
  return <div className="dynamic-qr-wrap" aria-live="polite">{qr ? <img src={qr} alt="QR Code temporário da carteira VIVA+, atualizado a cada 20 segundos" width="100" height="100"/> : <QrCode size={43} aria-hidden="true"/>}<small>{error || `Atualiza em ${seconds}s`}</small></div>;
}

function LockedPanel({onAuth}) { return <div className="panel locked-panel"><span className="locked-icon"><LockKeyhole size={28}/></span><h2>Entre para acessar sua carteira</h2><p>Crie uma conta gratuita para acompanhar seu histórico, seus selos e seus agendamentos.</p><button className="btn btn-primary" onClick={onAuth}>Entrar ou criar conta <ArrowRight size={16}/></button></div>; }

function CampaignPage({user,campaigns,onAuth,onBook}) { return <div className="page-stack"><PageHeading eyebrow="MOBILIZAÇÃO INTELIGENTE" title="Campanhas" description="Acompanhe ações de mobilização e descubra como participar." action={!user&&<button className="btn btn-primary" onClick={onAuth}>Entrar <ArrowRight size={15}/></button>}/><div className="campaign-hero"><div><span className="impact-label"><HeartPulse size={14}/> SOLIDARIEDADE EM MOVIMENTO</span><h2>Uma corrente que<br/>não pode parar.</h2><p>Campanhas conectam necessidades dos serviços de hemoterapia com pessoas dispostas a ajudar.</p></div><div className="campaign-hero-icon"><HeartPulse size={80}/><span><Droplet fill="currentColor"/></span></div></div>{campaigns.length?<div className="campaign-grid">{campaigns.map((c,i)=><article className="campaign-card" key={c.id}><div className={`campaign-card-top cc-${i%3}`}><span><HeartPulse size={23}/></span><small><i/> ATIVA</small></div><div className="campaign-card-body"><span className="section-kicker">{c.region}{c.bloodType?` · ${c.bloodType}`:""}</span><h3>{c.title}</h3><p>{c.description}</p><div className="campaign-meta"><span><CalendarDays size={15}/> Até {fmtDate(c.endDate)}</span><span><MapPin size={15}/> {c.hemocenter||"Rede VIVA+"}</span></div><button className="btn btn-secondary btn-full" onClick={onBook}>Quero participar <ArrowRight size={15}/></button></div></article>)}</div>:<div className="panel empty-campaigns"><span><HeartPulse size={27}/></span><h2>{user?"Nenhuma campanha ativa para sua região":"Participe dessa corrente"}</h2><p>{user?"Quando uma instituição cadastrar campanhas ativas, elas aparecerão aqui.":"Crie sua conta para acompanhar campanhas e agendar uma visita a um ponto de coleta."}</p>{!user&&<button className="btn btn-primary" onClick={onAuth}>Criar conta gratuita</button>}</div>}<div className="notice-box"><b>Mobilização responsável</b><p>Campanhas e critérios de elegibilidade devem ser definidos pelos serviços de hemoterapia. As notificações respeitam as preferências do usuário. A aptidão para doar é decidida presencialmente pela equipe de saúde.</p></div></div>; }

function CentersPage({centers,search,setSearch}) { return <div className="page-stack"><PageHeading eyebrow="REDE DE COLETA" title="Encontre um hemocentro" description="Consulte as unidades cadastradas no protótipo e planeje sua visita."/><div className="searchbar"><MapPin size={19}/><input aria-label="Buscar hemocentros por unidade, região ou endereço" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por unidade, região ou endereço…"/>{search&&<button onClick={()=>setSearch("")}><X size={16}/></button>}</div><div className="center-grid">{centers.map((c,i)=><article className="panel center-card" key={c.id}><div className={`center-card-art art-${i%3}`}><div className="center-art-icon"><Building2 size={31}/></div><span className="demo-tag">UNIDADE DEMO</span><div className="art-line"/></div><div className="center-card-body"><span className="section-kicker">{c.region} · {c.city}/{c.state}</span><h3>{c.name}</h3><p><MapPin size={15}/>{c.address}</p><p><Clock3 size={15}/>{c.opening_hours || "Consulte a instituição"}</p><div className="center-card-footer"><span><i/> Cadastro demonstrativo</span><button className="icon-button" title="Copiar endereço" onClick={()=>navigator.clipboard?.writeText(c.address)}><ArrowUpRight size={17}/></button></div></div></article>)}</div>{centers.length===0&&<div className="panel empty-campaigns"><h3>Nenhuma unidade encontrada</h3><p>Tente buscar por outra palavra.</p></div>}<div className="notice-box"><b>Antes de se deslocar</b><p>As unidades e os endereços desta versão são demonstrativos, não são diretório oficial. Confirme o endereço, horários e condições diretamente com o serviço de hemoterapia antes de sair de casa.</p></div></div>; }

function AppointmentsPage({user,appointments,onBook,onCancel}) { return <div className="page-stack"><PageHeading eyebrow="ORGANIZE SUA VISITA" title="Agendamentos" description="Gerencie seus horários de doação registrados no VIVA+." action={<button className="btn btn-primary" onClick={onBook}><CalendarDays size={16}/> Novo agendamento</button>}/>{!user?<LockedPanel onAuth={()=>{}}/>:appointments.length?<div className="appointment-list">{appointments.map(a=><div className="panel appointment-card" key={a.id}><div className="appointment-date"><span>{new Date(`${a.date}T12:00:00`).toLocaleDateString("pt-BR",{month:"short"}).replace(".","").toUpperCase()}</span><b>{new Date(`${a.date}T12:00:00`).getDate()}</b><small>{new Date(`${a.date}T12:00:00`).getFullYear()}</small></div><div className="appointment-details"><span className={`status-pill ${a.status}`}>{a.status==="confirmed"?"Confirmado":a.status==="cancelled"?"Cancelado":"Concluído"}</span><h3>{a.hemocenter}</h3><p><MapPin size={15}/>{a.region} · {a.address}</p><p><Clock3 size={15}/>{a.time}</p></div>{a.status==="confirmed"&&<button className="btn btn-quiet-danger" onClick={()=>onCancel(a.id)}>Cancelar</button>}</div>)}</div>:<div className="panel empty-campaigns"><span><CalendarDays size={27}/></span><h2>Você ainda não tem agendamentos</h2><p>Escolha uma unidade e uma data para registrar um horário no protótipo.</p><button className="btn btn-primary" onClick={onBook}>Agendar agora <ArrowRight size={15}/></button></div>}<div className="notice-box"><b>Agendamento não é confirmação de aptidão</b><p>O horário é apenas uma reserva demonstrativa. A triagem presencial do hemocentro determina se a doação pode ser realizada naquele dia.</p></div></div>; }

function BadgesPage({count}) { return <div className="page-stack"><PageHeading eyebrow="RECONHECIMENTO CIDADÃO" title="Meus selos" description="O reconhecimento cresce com o histórico de doações validado por instituições."/><div className="badge-intro"><div className="badge-intro-symbol"><Award size={46}/></div><div><span className="section-kicker">SELO CIDADÃO SOLIDÁRIO</span><h2>Solidariedade que deixa marcas.</h2><p>Os selos são reconhecimento simbólico. Não representam dinheiro, pagamento ou vantagem comercial em troca de doação.</p></div></div><div className="badge-grid">{levels.map(l=><div className={`panel badge-card ${count>=l.count?"badge-earned":""}`} key={l.name}><div className="badge-medal" style={{"--level-color":l.color}}><Award size={36}/>{count>=l.count&&<span><Check size={13}/></span>}</div><span className={`badge-state ${count>=l.count?"state-earned":""}`}>{count>=l.count?"CONQUISTADO":"PRÓXIMO MARCO"}</span><h3>{l.name}</h3><b>{l.count} {l.count===1?"doação validada":"doações validadas"}</b><p>{l.text}</p><div className="badge-progress"><span style={{width:`${Math.min(100,count/l.count*100)}%`,background:l.color}}/></div><small>{Math.min(count,l.count)} de {l.count}</small></div>)}</div><div className="notice-box"><b>Como os selos funcionam</b><p>O nível é calculado automaticamente a partir das doações registradas e validadas por hemocentros parceiros. Autodeclarações não contam para a progressão.</p></div></div>; }

function SettingsPage({user,preferences,setPreferences,onSubmit,onAuth}) { if(!user)return <div className="page-stack"><PageHeading eyebrow="CONTROLE DE DADOS" title="Preferências" description="Escolha como deseja receber comunicações do VIVA+."/><LockedPanel onAuth={onAuth}/></div>; return <div className="page-stack"><PageHeading eyebrow="CONTROLE DE DADOS" title="Preferências" description="Você controla quais comunicações deseja receber."/><form className="panel settings-panel" onSubmit={onSubmit}><div className="settings-intro"><span className="icon-soft"><Bell/></span><div><h2>Notificações</h2><p>Suas escolhas podem ser alteradas a qualquer momento.</p></div></div><label className="toggle-row"><span><b>Campanhas para meu perfil</b><small>Receber avisos sobre campanhas de mobilização.</small></span><input type="checkbox" checked={preferences.notificationCampaigns} onChange={e=>setPreferences({...preferences,notificationCampaigns:e.target.checked})}/></label><label className="toggle-row"><span><b>Lembretes de elegibilidade</b><small>Receber lembretes para consultar quando pode doar novamente.</small></span><input type="checkbox" checked={preferences.notificationEligibility} onChange={e=>setPreferences({...preferences,notificationEligibility:e.target.checked})}/></label><button className="btn btn-primary">Salvar preferências <Check size={16}/></button><div className="notice-box"><b>Privacidade em primeiro lugar</b><p>Este protótipo não envia notificações reais. As preferências ficam registradas no banco para demonstrar o fluxo.</p></div></form></div>; }

function InstitutionPage({user,summary,donors,centers,campaignForm,setCampaignForm,createCampaign,donationForm,setDonationForm,validateDonation,busy}) {
  if(!user||!["admin","hemocenter"].includes(user.role))return <div className="page-stack"><PageHeading eyebrow="ÁREA RESTRITA" title="Painel institucional" description="Ferramentas de demonstração para perfis de hemocentro e administração."/><div className="notice-box"><b>Acesso restrito</b><p>Esta área exige um perfil institucional criado e autorizado pelo responsável técnico. O cadastro público não cria contas institucionais.</p></div></div>;
  return <div className="page-stack"><PageHeading eyebrow="DADOS AGREGADOS" title="Painel institucional" description="Indicadores operacionais do protótipo. Dados reais só estarão disponíveis após integração autorizada."/><div className="institution-warning"><ShieldCheck size={18}/><span><b>Modo demonstrativo</b> · Indicadores calculados a partir do banco local, não representam resultados reais do projeto.</span></div><div className="stats-grid institution-stats"><StatCard icon={Droplet} label="Doações validadas" value={summary?.donations??0} detail="Registros no banco" color="green"/><StatCard icon={Users} label="Doadores únicos" value={summary?.donors??0} detail="Com doação validada" color="blue"/><StatCard icon={CalendarDays} label="Agendamentos ativos" value={summary?.appointments??0} detail="Reservas confirmadas" color="gold"/><StatCard icon={Activity} label="Campanhas ativas" value={summary?.campaigns??0} detail="Mobilização cadastrada" color="rose"/></div><div className="institution-forms"><form className="panel institution-form" onSubmit={createCampaign}><div className="panel-head"><div><span className="section-kicker">MOBILIZAÇÃO</span><h2>Criar campanha</h2></div><HeartPulse/></div><Field label="Título"><input required value={campaignForm.title} onChange={e=>setCampaignForm({...campaignForm,title:e.target.value})} placeholder="Ex.: Junho Vermelho"/></Field><Field label="Descrição"><textarea required rows="3" value={campaignForm.description} onChange={e=>setCampaignForm({...campaignForm,description:e.target.value})} placeholder="Explique a campanha…"/></Field><div className="form-row"><Field label="Tipo sanguíneo (opcional)"><select value={campaignForm.bloodType} onChange={e=>setCampaignForm({...campaignForm,bloodType:e.target.value})}><option value="">Todos os tipos</option>{bloodTypes.map(t=><option key={t}>{t}</option>)}</select></Field><Field label="Região"><select value={campaignForm.region} onChange={e=>setCampaignForm({...campaignForm,region:e.target.value})}>{["Nacional","Centro","Zona Leste","Zona Sul","Zona Norte","Zona Oeste"].map(t=><option key={t}>{t}</option>)}</select></Field></div><div className="form-row"><Field label="Início"><input type="date" required value={campaignForm.startDate} onChange={e=>setCampaignForm({...campaignForm,startDate:e.target.value})}/></Field><Field label="Fim"><input type="date" required min={campaignForm.startDate} value={campaignForm.endDate} onChange={e=>setCampaignForm({...campaignForm,endDate:e.target.value})}/></Field></div><Field label="Hemocentro associado"><select value={campaignForm.hemocenterId} onChange={e=>setCampaignForm({...campaignForm,hemocenterId:e.target.value})}><option value="">Rede VIVA+</option>{centers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><button className="btn btn-primary btn-full" disabled={busy}>Publicar campanha <ArrowRight size={15}/></button></form><form className="panel institution-form" onSubmit={validateDonation}><div className="panel-head"><div><span className="section-kicker">VALIDAÇÃO OFICIAL</span><h2>Registrar doação</h2></div><ShieldCheck/></div><p className="form-description">Registre uma doação somente após conferência no fluxo institucional autorizado.</p><Field label="Doador"><select required value={donationForm.userId} onChange={e=>setDonationForm({...donationForm,userId:e.target.value})}><option value="">Selecione o doador</option>{donors.map(d=><option key={d.id} value={d.id}>#{d.id} · {d.name} ({d.email})</option>)}</select></Field><Field label="Data da doação"><input type="date" required max={today} value={donationForm.date} onChange={e=>setDonationForm({...donationForm,date:e.target.value})}/></Field><div className="notice-box"><b>Controle de acesso</b><p>Somente perfis institucionais autorizados podem validar doações. O protótipo não integra com sistemas clínicos reais.</p></div><button className="btn btn-primary btn-full" disabled={busy}>Validar doação <Check size={16}/></button></form></div><div className="panel table-panel"><div className="panel-head"><div><span className="section-kicker">CADASTROS</span><h2>Doadores registrados</h2></div><span className="table-count">{donors.length} doador(es)</span></div><div className="table-wrap"><table><thead><tr><th>ID</th><th>Nome</th><th>Região</th><th>Última doação</th></tr></thead><tbody>{donors.map(d=><tr key={d.id}><td>#{d.id}</td><td>{d.name}</td><td>{d.region||"Não informada"}</td><td>{fmtDate(d.lastDonationDate)}</td></tr>)}</tbody></table></div></div></div>;
}

createRoot(document.getElementById("root")).render(<App/>);
