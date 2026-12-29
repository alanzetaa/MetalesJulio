import { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import logoIcon from "../../assets/logo-icon.png";
import { VisitanteProvider } from "../../context/VisitanteContext";
import { LoginModal } from "../auth/LoginModal";
import { RegisterModal } from "../auth/RegisterModal";
import { ForgotPasswordModal } from "../auth/ForgotPasswordModal";
import { SumateModal } from "../comunidad/SumateModal";
import { TerminosModal } from "../perfil/TerminosModal";
import { registrarEvento, type AccionSinCuenta } from "../../lib/visitas";
import { borrarBusqueda } from "../../utils/volverA";

/**
 * Lo que ve alguien SIN cuenta en "Buscar en la comunidad" y en los perfiles
 * públicos (ver reglas.md, "Comunidad abierta"): el mismo encabezado oscuro de
 * la app, pero sin menú lateral (todo lo demás pide cuenta) y con "Ingresar" y
 * "Sumate gratis" en lugar del saludo y "Salir".
 *
 * Al iniciar sesión, AppShell cambia solo al modo miembro y este componente
 * (con sus modales) desaparece.
 */
export function VisitanteShell() {
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [terminosOpen, setTerminosOpen] = useState(false);
  const [accionPedida, setAccionPedida] = useState<AccionSinCuenta | null>(null);
  const { pathname } = useLocation();

  // Lo que se guardó al tocar algo en /buscar (la búsqueda y el mensaje que
  // quería mandar) vale solo si se ingresa desde ahí. Si el visitante se va a
  // otra página (por ejemplo, al perfil de otro artesano), se descarta: si
  // no, al ingresar después y abrir el buscador se le abría un mensaje viejo
  // que ya no quería mandar.
  useEffect(() => {
    const limpio = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    if (limpio !== "/buscar") borrarBusqueda();
  }, [pathname]);

  const visitante = useMemo(
    () => ({
      esVisitante: true,
      pedirCuenta: (accion: AccionSinCuenta) => {
        registrarEvento("sin_cuenta", { detalle: accion });
        setAccionPedida(accion);
      },
    }),
    []
  );

  return (
    <VisitanteProvider value={visitante}>
      {/* Que los buscadores no indexen los trabajos ni las fotos de la gente
          (vercel.json ya manda X-Robots-Tag en /buscar y /perfil; esto cubre
          además a quien navega sin recargar). React lo sube al <head> y lo
          saca al salir del modo visitante. */}
      <meta name="robots" content="noindex, noimageindex" />
      <div className="visitante-shell">
        <header className="app-topbar app-topbar-visitante">
          <div className="app-topbar-row">
            <Link to="/" className="logo" title="Ir a la portada">
              <img src={logoIcon} alt="Metales Julio" className="logo-badge" />
              <span className="logo-text">
                <strong>METALES JULIO</strong>
                <span>Comunidad de oficios</span>
              </span>
            </Link>
            <span className="app-slogan">Un lugar para crecer entre todos</span>
            <div className="app-topbar-actions">
              <button type="button" className="btn btn-outline-light" onClick={() => setLoginOpen(true)}>
                Ingresar
              </button>
              <button type="button" className="btn btn-accent" onClick={() => setRegisterOpen(true)}>
                {/* Un solo hijo: .btn es flex con gap, y "Sumate" + " gratis"
                    sueltos quedaban con doble separación. */}
                <span>
                  Sumate<span className="btn-label-gratis"> gratis</span>
                </span>
              </button>
            </div>
          </div>
        </header>
        <main className="app-content app-content-visitante">
          <Outlet />
        </main>
        {/* Pie mínimo: los mismos Términos que el pie de la portada. */}
        <footer className="visitante-pie">
          <button type="button" className="link-btn" onClick={() => setTerminosOpen(true)}>
            Términos y Condiciones
          </button>
        </footer>
      </div>

      <SumateModal
        accion={accionPedida}
        onClose={() => setAccionPedida(null)}
        onCrearCuenta={() => {
          setAccionPedida(null);
          setRegisterOpen(true);
        }}
        onIngresar={() => {
          setAccionPedida(null);
          setLoginOpen(true);
        }}
      />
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
    </VisitanteProvider>
  );
}
