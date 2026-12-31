import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import logoIcon from "../assets/logo-icon.png";
import { useMemberCount } from "../hooks/useMemberCount";
import { useCountUp } from "../hooks/useCountUp";
import { LoginModal } from "../components/auth/LoginModal";
import { RegisterModal } from "../components/auth/RegisterModal";
import { ForgotPasswordModal } from "../components/auth/ForgotPasswordModal";
import { TerminosModal } from "../components/perfil/TerminosModal";
import "../styles/landing.css";

// Portada pública "Forja" (diseño de Alan en Claude Design, ver DESIGN.md).
// Desde la "comunidad abierta" (pedido de Bruno, diciembre 2026) los trabajos
// se ven sin cuenta en /buscar: el botón del hero lleva ahí. Publicar,
// escribir, dar me gusta y guardar siguen pidiendo registro — ver reglas.md,
// "Comunidad abierta".

const TIENDA_URL = "https://www.tiendametalesjulio.com.ar/";

// Chispas que suben desde el resplandor del hero: posición, demora, duración y
// deriva lateral distintas para que no se lea como un patrón repetido.
const CHISPAS = [
  { left: 41, delay: 3.1, dur: 3.9, dx: -18, size: 3 },
  { left: 44, delay: 0, dur: 3.6, dx: -10, size: 3 },
  { left: 46, delay: 2.8, dur: 4.2, dx: 14, size: 2 },
  { left: 48, delay: 0.7, dur: 3.4, dx: -6, size: 4 },
  { left: 50, delay: 1.9, dur: 4.4, dx: 22, size: 2 },
  { left: 51, delay: 1.3, dur: 3.7, dx: 8, size: 3 },
  { left: 53, delay: 0.4, dur: 3.3, dx: -16, size: 3 },
  { left: 55, delay: 2.1, dur: 4.0, dx: 12, size: 4 },
  { left: 57, delay: 3.4, dur: 3.5, dx: -8, size: 2 },
  { left: 58, delay: 1.8, dur: 4.1, dx: 18, size: 3 },
  { left: 39, delay: 2.4, dur: 4.3, dx: -24, size: 2 },
  { left: 61, delay: 0.9, dur: 3.8, dx: 26, size: 2 },
];

const PASOS = [
  {
    titulo: "Te registrás",
    texto: "Creás tu cuenta con Google o con email y completás tu perfil: nombre, DNI y contacto.",
  },
  {
    titulo: "Publicás lo que ofrecés o buscás",
    texto: "Subís tus trabajos con fotos, rubro y descripción. También podés publicar lo que estás buscando.",
  },
  {
    titulo: "La comunidad te encuentra",
    texto: "Te buscan por rubro, guardan tus trabajos y te escriben por mensaje directo.",
  },
];

const PREGUNTAS = [
  {
    pregunta: "¿Sumarse tiene costo?",
    respuesta: "No. Registrarte y publicar tus trabajos es gratis.",
  },
  {
    pregunta: "¿Quién ve mi DNI y mi CUIT?",
    respuesta:
      "No se muestran en la comunidad. Solo los ve el equipo que administra la plataforma. El DNI lo pedimos para que cada persona tenga una sola cuenta.",
  },
  {
    pregunta: "¿Puedo ver los trabajos sin registrarme?",
    respuesta:
      "Sí. Cualquiera puede ver los trabajos y lo que se busca en la comunidad. Para publicar, escribirle a alguien, dar me gusta o guardar tenés que crear tu cuenta gratis. Para publicar y escribir, además, completás tu perfil con tu DNI: así sigue siendo un espacio de confianza.",
  },
  {
    pregunta: "¿Qué oficios pueden participar?",
    respuesta:
      "Todos los oficios del metal: joyería, platería criolla, mates y bombillas, cuchillería, arte y escultura en metal, soldadura, torno y mecanizado y más. También se publican cursos y clases.",
  },
];

function textoMiembros(n: number): string {
  return n === 1 ? "persona ya forma parte de la comunidad" : "personas ya forman parte de la comunidad";
}

function IconoExterno() {
  return (
    <svg className="fj-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 16 16 8M9 8h7v7" />
    </svg>
  );
}

function IconoFlecha() {
  return (
    <svg className="fj-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function IconoMas() {
  return (
    <svg className="fj-icon fj-qa-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconoCandado() {
  return (
    <svg className="fj-icon fj-privacy-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function IconoMenu({ abierto }: { abierto: boolean }) {
  return (
    <svg className="fj-icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      {abierto ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}

export function PublicLandingPage() {
  const { data: memberCount } = useMemberCount();
  const contador = useCountUp<HTMLDivElement>(memberCount);
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [terminosOpen, setTerminosOpen] = useState(false);

  const abrirRegistro = () => setRegisterOpen(true);
  const abrirLogin = () => setLoginOpen(true);
  const cerrarMenu = () => setMenuOpen(false);

  // undefined = todavía cargando; null = no se pudo leer el número.
  const sinNumero = memberCount === null;
  const numeroVisible = contador.value == null ? "—" : contador.value.toLocaleString("es-AR");

  return (
    <div id="publicView" className="fj">
      <header className="fj-header">
        <div className="fj-header-row">
          <a href="#inicio" className="fj-brand" onClick={cerrarMenu}>
            <img src={logoIcon} alt="" width={257} height={147} />
            <span className="fj-brand-text">
              <strong>METALES JULIO</strong>
              <span>Comunidad de oficios</span>
            </span>
          </a>
          <nav id="fj-menu" aria-label="Principal" className={"fj-nav" + (menuOpen ? " is-open" : "")}>
            <a href="#como-funciona" onClick={cerrarMenu}>
              Cómo funciona
            </a>
            <a href="#preguntas" onClick={cerrarMenu}>
              Preguntas frecuentes
            </a>
            <a href={TIENDA_URL} target="_blank" rel="noopener noreferrer" onClick={cerrarMenu}>
              Tienda oficial
              <IconoExterno />
            </a>
          </nav>
          <div className="fj-actions">
            {/* Siempre a la vista, también en el celular: la sesión no persiste
                entre recargas, así que los miembros ingresan casi cada vez. */}
            <button type="button" className="fj-btn fj-btn-ghost" onClick={abrirLogin}>
              Ingresar
            </button>
            <button type="button" className="fj-btn fj-btn-solid" onClick={abrirRegistro}>
              <span>
                Sumate<span className="fj-gratis"> gratis</span>
              </span>
            </button>
            <button
              type="button"
              className="fj-menu-btn"
              aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={menuOpen}
              aria-controls="fj-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <IconoMenu abierto={menuOpen} />
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="fj-hero" id="inicio">
          <div className="fj-hero-glow" aria-hidden="true" />
          <div className="fj-sparks" aria-hidden="true">
            {CHISPAS.map((c, i) => (
              <span
                key={i}
                className="fj-spark"
                style={
                  {
                    left: `${c.left}%`,
                    width: c.size,
                    height: c.size,
                    animationDelay: `${c.delay}s`,
                    animationDuration: `${c.dur}s`,
                    "--fj-dx": `${c.dx}px`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <div className="fj-hero-inner">
            <h1 className="fj-rise">
              El punto de encuentro de los <br />
              <span className="fj-shine">artesanos y oficios del metal</span>
            </h1>
            <p className="fj-lead fj-rise">
              Joyeros, plateros, orfebres, cuchilleros, cinceladores y todos los oficios del metal muestran sus trabajos.
              Quien los necesita los encuentra y les escribe directo.
            </p>
            <Link to="/buscar" className="fj-btn fj-btn-ghost fj-hero-cta fj-rise">
              Ver los trabajos de la comunidad
              <IconoFlecha />
            </Link>
            <p className="fj-signature fj-rise">Un proyecto de Metales Julio</p>
          </div>
        </section>

        <section className="fj-count" aria-label="La comunidad hoy">
          <div className="fj-count-inner" ref={contador.ref}>
            {sinNumero ? (
              <p className="fj-count-label">Sumate a la comunidad de oficios del metal</p>
            ) : (
              <>
                <p className="fj-sr">
                  {memberCount == null
                    ? "Cargando la cantidad de miembros"
                    : `${memberCount.toLocaleString("es-AR")} ${textoMiembros(memberCount)}`}
                </p>
                <strong className={"fj-count-num fj-shine" + (contador.done ? " is-done" : "")} aria-hidden="true">
                  {numeroVisible}
                </strong>
                <div className="fj-count-text">
                  <p className="fj-count-label" aria-hidden="true">
                    {textoMiembros(memberCount ?? 0)}
                  </p>
                  <p className="fj-count-note">
                    Artesanos y gente que busca un trabajo en metal, cada uno registrado con su DNI. Se escriben por
                    mensaje directo, sin intermediarios.
                  </p>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="fj-how" id="como-funciona" aria-labelledby="fj-how-title">
          <div className="fj-how-inner">
            <h2 id="fj-how-title" className="fj-h2">
              Tres pasos y estás adentro
            </h2>
            <ol className="fj-steps">
              {PASOS.map((p, i) => (
                <li key={p.titulo} className="fj-step">
                  <span className="fj-step-num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3>{p.titulo}</h3>
                  <p>{p.texto}</p>
                </li>
              ))}
            </ol>
            <p className="fj-privacy">
              <IconoCandado />
              Tu DNI, tu CUIT, tu email, tu celular y tu dirección no se muestran en la comunidad.
            </p>
          </div>
        </section>

        <section className="fj-faq" id="preguntas" aria-labelledby="fj-faq-title">
          <div className="fj-faq-inner">
            <h2 id="fj-faq-title" className="fj-h2">
              Preguntas frecuentes
            </h2>
            <div className="fj-faq-list">
              {PREGUNTAS.map((q) => (
                <details key={q.pregunta} className="fj-qa">
                  <summary>
                    {q.pregunta}
                    <IconoMas />
                  </summary>
                  <p>{q.respuesta}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="fj-footer">
        <div className="fj-footer-inner">
          <div className="fj-footer-cols">
            <div className="fj-footer-col">
              <h2>Metales Julio (tienda oficial)</h2>
              <a href={TIENDA_URL} target="_blank" rel="noopener noreferrer">
                tiendametalesjulio.com.ar
                <IconoExterno />
              </a>
              <p>Av. Warnes 702, CABA</p>
              <p>(011) 4854-6268 / 4857-3459</p>
            </div>
            <div className="fj-footer-col">
              <h2>Seguinos</h2>
              <a href="https://instagram.com/metales.julio" target="_blank" rel="noopener noreferrer">
                Instagram @metales.julio
              </a>
              <a href="https://facebook.com/metales.julio" target="_blank" rel="noopener noreferrer">
                Facebook @metales.julio
              </a>
            </div>
          </div>
          <div className="fj-footer-bottom">
            <span>© {new Date().getFullYear()} Comunidad Metales Julio — Todos los derechos reservados</span>
            <span>Proyecto comunitario, no afiliado oficialmente a la tienda</span>
            <button type="button" className="fj-terms" onClick={() => setTerminosOpen(true)}>
              Términos y Condiciones
            </button>
          </div>
        </div>
      </footer>

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onForgotPassword={() => {
          setLoginOpen(false);
          setForgotOpen(true);
        }}
      />
      <RegisterModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
      <ForgotPasswordModal open={forgotOpen} onClose={() => setForgotOpen(false)} />
      <TerminosModal open={terminosOpen} onClose={() => setTerminosOpen(false)} />
    </div>
  );
}
