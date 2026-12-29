// Texto de arranque, genérico para este tipo de comunidad (conecta gente,
// no interviene en las operaciones entre miembros) -- pedido explícito del
// dueño para completar el perfil mientras se define una versión definitiva
// más adelante. Ver reglas.md ("Términos y Condiciones").
export function TerminosContenido() {
  return (
    <div style={{ fontSize: 14, lineHeight: 1.6 }}>
      {/* Fecha fija (antes mostraba la fecha de hoy, así que nunca se sabía
          cuándo había cambiado el texto de verdad). Si el texto cambia,
          actualizar esta línea. En diciembre de 2026 el texto cambió (la
          comunidad pasó a ser abierta) SIN subir TERMINOS_VERSION_ACTUAL, por
          decisión explícita del dueño: nadie tiene que volver a aceptarlos.
          Ver constants/terminos.ts. */}
      <p className="hint" style={{ marginTop: 0 }}>Última actualización: diciembre de 2026</p>

      <h4>1. Qué es esta plataforma</h4>
      <p>
        Comunidad Metales Julio es un espacio de encuentro entre artesanos, técnicos y oficios vinculados
        al metal (soldadores, herreros, joyeros, torneros, escultores y similares) y personas que buscan
        sus productos o servicios. Su único propósito es facilitar el contacto entre las partes.
      </p>

      <h4>2. No somos parte de ninguna transacción</h4>
      <p>
        Metales Julio y los responsables de esta plataforma <strong>no son parte, no intervienen y no se
        benefician económicamente</strong> de ningún acuerdo, compraventa, encargo de trabajo o
        intercambio que se realice entre los miembros de la comunidad. Cualquier trato, pago, entrega,
        garantía, plazo o condición se acuerda exclusivamente entre las personas involucradas, bajo su
        propia responsabilidad.
      </p>

      <h4>3. Sin responsabilidad por lo que ocurra entre miembros</h4>
      <p>No garantizamos ni respondemos por:</p>
      <ul style={{ paddingLeft: 20, margin: "0 0 12px" }}>
        <li>La calidad, legalidad, veracidad o cumplimiento de lo publicado u ofrecido por cualquier miembro.</li>
        <li>El resultado de cualquier acuerdo, trabajo, compra o venta pactada entre miembros.</li>
        <li>Daños, pérdidas, incumplimientos, estafas o conflictos que puedan surgir entre las partes.</li>
      </ul>
      <p>
        Cada persona es responsable de verificar con quién trata y de resolver cualquier desacuerdo
        directamente con la otra parte.
      </p>

      <h4>4. Tus datos</h4>
      <p>
        Al registrarte nos das tu nombre, apellido, DNI, email y ciudad y, si querés, tu CUIT, tu celular y
        tu dirección. Pedimos el DNI para que cada persona tenga una sola cuenta.{" "}
        <strong>
          Tu DNI, tu CUIT, el email de tu cuenta, tu celular y tu dirección no se muestran en la comunidad
        </strong>
        : solo los ve el equipo que administra la plataforma. Mientras escribís tu dirección, la buscamos
        en OpenStreetMap para sugerirte opciones.
      </p>
      <p>
        <strong>La comunidad es abierta</strong>: cualquier persona que entre al sitio, tenga cuenta o no,
        puede ver tu nombre con la inicial de tu apellido, tu ciudad y provincia, la descripción de tu
        perfil y tus publicaciones con sus fotos. Por eso, no escribas teléfonos, emails ni direcciones en
        esos textos. El contacto entre miembros se hace exclusivamente por la mensajería privada de la
        plataforma, y para escribir o publicar hay que tener una cuenta con el perfil completo.
      </p>
      <p>
        El equipo que administra la plataforma tiene acceso a todos los mensajes y puede leerlos, por
        ejemplo para revisar denuncias, problemas técnicos o usos indebidos. También ve cuándo fue tu
        última conexión, y puede entrar a tu cuenta para esas mismas revisiones: cuando lo hace, queda
        registrado quién lo hizo y cuándo.
      </p>
      <p>
        Para saber cuánta gente visita el sitio, tu navegador guarda un código elegido al azar (no es tu
        nombre ni tu email) y anotamos qué páginas y qué perfiles se miran, cuándo alguien inicia sesión
        o abre el formulario para registrarse, si alguien intenta dar me gusta, guardar o escribir sin
        cuenta, desde qué tipo de aparato y desde dónde llegó (por ejemplo, desde Instagram). Este
        registro no guarda tu IP ni tu cuenta. Es solo para
        estadísticas internas y se borra a los 120 días. Los servicios que alojan el sitio registran la IP
        por seguridad, como en cualquier página.
      </p>
      <p>
        Tus datos son utilizados <strong>exclusivamente por Comunidad Metales Julio</strong>, únicamente
        para el funcionamiento de la plataforma: administrar tu cuenta, mostrar tu perfil y tus
        publicaciones, permitir que otros miembros te contacten a través de la mensajería interna, medir
        cuánta gente visita el sitio y comunicarnos con vos cuando sea necesario (por ejemplo, avisos
        sobre tu cuenta o tus publicaciones, novedades relevantes de la comunidad, o soporte ante un
        problema o un reporte). <strong>No vendemos ni alquilamos tus datos, y no los compartimos con
        terceros</strong>, salvo con los servicios que hacen funcionar el sitio —alojamiento, estadísticas
        de visitas y medición de velocidad (Vercel), base de datos (Supabase), envío de mails (Resend),
        sugerencia de direcciones (OpenStreetMap), tipografías (Google Fonts), banderas de países
        (flagcdn) e inicio de sesión con Google si lo elegís— o cuando
        una autoridad competente lo exija por ley. Algunos de estos servicios tienen servidores fuera de
        la Argentina. Podés pedir en cualquier momento que corrijamos o eliminemos tus datos
        escribiéndonos por los medios de contacto de la plataforma.
      </p>

      <h4>5. Tu responsabilidad como miembro</h4>
      <p>
        Sos responsable de que los datos que cargues sean verdaderos, de las publicaciones que hagas, y de
        cómo te comuniques con otros miembros. No está permitido usar la comunidad para fines distintos a
        los que fue creada (ofrecer o buscar trabajos/artesanías vinculadas al metal).
      </p>

      <h4>6. Moderación</h4>
      <p>
        Nos reservamos el derecho de suspender o eliminar cuentas o publicaciones que incumplan estas
        condiciones o que generen reportes de mal uso, sin que eso genere derecho a reclamo alguno.
      </p>

      <h4>7. Cambios en estos términos</h4>
      <p>
        Estos términos pueden actualizarse con el tiempo. Los cambios importantes se van a avisar dentro
        de la plataforma.
      </p>
    </div>
  );
}
