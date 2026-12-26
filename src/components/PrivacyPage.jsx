import { useBack } from '../hooks/useBack';
import { FullPage } from './FullPage';

/** Qué se guarda, quién lo ve y cómo borrarlo. Si la app guarda o manda algo nuevo, se pone aquí. */
export function PrivacyPage({ onBack }) {
  useBack(true, onBack);
  return (
    <FullPage title="Privacidad" onBack={onBack}>
      <div className="page-text">
        <h2>Qué se guarda</h2>
        <ul>
          <li>Tu correo, para entrar. Si entras con Google, también el nombre y la foto que manda Google.</li>
          <li>Tus rutinas, los ejercicios que crees, tus entrenos, tus ajustes y lo que respondas a las propuestas del informe del lunes.</li>
          <li>Solo si los apuntas: tu peso, tu altura, tus notas y el diario (sueño, energía, molestias…). Son datos de salud: puedes usar la app sin ponerlos.</li>
          <li>Si enciendes el Club: tu nombre, tus amigos y lo que publiques.</li>
        </ul>
        <p>Se usa para que la app funcione. No hay anuncios, no se vende nada y no se mide lo que haces.</p>

        <h2>Quién lo ve</h2>
        <ul>
          <li>Tú. Otras personas con cuenta no ven tus entrenos, tu peso ni tu diario.</li>
          <li>Quien te invitó ve tu correo y cuántos días entrenas cada semana.</li>
          <li>Tus amigos del Club ven tu nombre y los entrenos que publiques; los kilos, solo si los enseñas. Si alguien denuncia una publicación, la ve quien lleva la app.</li>
          <li>Quien tenga el enlace de una rutina que compartas ve esa rutina, hasta que dejes de compartirla.</li>
          <li>Quien lleva la app puede entrar en la base de datos para arreglar un fallo.</li>
        </ul>

        <h2>Dónde está</h2>
        <ul>
          <li>En Supabase, el servicio que guarda las cuentas y los datos, y una copia en tu móvil. La web está en Vercel.</li>
          <li>La letra se descarga de Google y las versiones nuevas para Android, de GitHub: ven desde qué conexión se piden, no tus entrenos.</li>
          <li>Si activas el aviso de fin de descanso en la web, pasa por el servicio de avisos de tu navegador (Apple, Google, Mozilla o Microsoft).</li>
          <li>Si conectas Spotify, la conexión se guarda solo en tu móvil.</li>
          <li>El comentario de cada entreno y el informe del lunes los calcula la app en tu móvil: no se mandan a ningún sitio.</li>
          <li>El entrenador con inteligencia artificial viene apagado. En una cuenta que lo tenga, sus entrenos, su diario y su chat pasan por Claude, de Anthropic.</li>
        </ul>

        <h2>Llevártelo o borrarlo</h2>
        <ul>
          <li>Llevártelo: Ajustes → Copia de seguridad → Guardar una copia.</li>
          <li>Borrarlo todo: Ajustes → Borrar mi cuenta. Se borra al momento; en las copias que haga Supabase por seguridad puede tardar unos días en desaparecer.</li>
          <li>Para cualquier duda, o para corregir algo que no puedas cambiar tú, habla con quien te invitó.</li>
        </ul>
      </div>
    </FullPage>
  );
}
