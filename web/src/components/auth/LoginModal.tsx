import { AvisoNavegadorInterno } from "./AvisoNavegadorInterno";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "../../lib/supabaseClient";
import { useToast } from "../../context/ToastContext";
import { Modal } from "../ui/Modal";
import { PassField } from "../ui/PassField";
import { loginSchema, type LoginFormValues } from "./authSchemas";
import { guardarVolverA } from "../../utils/volverA";

// Siempre la portada ("/"), sin importar desde qué página se abrió: ahora
// también se puede ingresar desde "Buscar en la comunidad" o un perfil (modo
// visitante), y Supabase solo acepta volver a direcciones de su lista de
// "Redirect URLs". Al volver, la portada manda a la página donde estaba la
// persona (si venía del modo visitante, ver utils/volverA.ts), o si no a
// /buscar o /perfil.
export function loginConGoogle() {
  // En la portada esto borra cualquier página vieja que hubiera quedado.
  guardarVolverA(window.location.pathname);
  void supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + "/" },
  });
}

interface Props {
  open: boolean;
  onClose: () => void;
  onForgotPassword: () => void;
}

export function LoginModal({ open, onClose, onForgotPassword }: Props) {
  const { showToast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginFormValues) {
    // Mismo criterio que con Google: desde la portada borra cualquier página
    // vieja a la que volver; desde el modo visitante la deja anotada.
    guardarVolverA(window.location.pathname);
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      showToast(error.message);
      return;
    }
    reset();
  }

  return (
    <Modal open={open} onClose={onClose} title="Ingresar">
      <button
        type="button"
        className="btn btn-dark"
        style={{ width: "100%", justifyContent: "center", marginBottom: 16 }}
        onClick={loginConGoogle}
      >
        Continuar con Google
      </button>
      <AvisoNavegadorInterno />
      <p className="divider-or">o ingresá con tu email</p>
      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
        <div className="form-row">
          <div className="field">
            <label htmlFor="liEmail">Email</label>
            <input id="liEmail" type="email" autoComplete="username" {...register("email")} />
            {errors.email && <p className="field-error">{errors.email.message}</p>}
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="liPassword">Contraseña</label>
            <PassField id="liPassword" autoComplete="current-password" {...register("password")} />
            {errors.password && <p className="field-error">{errors.password.message}</p>}
          </div>
        </div>
        <div style={{ textAlign: "right", margin: "-8px 0 4px" }}>
          <button type="button" className="link-btn" onClick={onForgotPassword}>
            ¿Olvidaste tu contraseña?
          </button>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-outline-dark" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-dark" disabled={isSubmitting}>
            Ingresar
          </button>
        </div>
      </form>
    </Modal>
  );
}
