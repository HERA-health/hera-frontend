import React, { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { randomUUID } from 'expo-crypto';
import { useTheme } from '../../../contexts/ThemeContext';
import { publicThemeStyle } from '../../../seo/publicNavigation';
import { sendProfessionalContact } from '../../../services/professionalContactService';
import { professionalContactCss } from './professionalContactStyles';

const sendErrors = {
  'rate-limited': 'Has alcanzado el límite de envíos. Vuelve a intentarlo más tarde.',
  invalid: 'Revisa el nombre, el correo y el mensaje antes de volver a enviarlo.',
  unavailable: 'No hemos podido confirmar el envío. Puedes volver a intentarlo.',
};

export function ProfessionalContact() {
  const { theme } = useTheme();
  const titleId = useId();
  const messageNoteId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const request = useRef<{ id: string; fingerprint: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    if (sent && dialog.current?.open) heading.current?.focus();
  }, [sent]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get('name') ?? '').trim();
    const email = String(values.get('email') ?? '').trim();
    const message = String(values.get('message') ?? '').trim();
    if (!name || !message) {
      const field = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(!name ? '[name="name"]' : '[name="message"]');
      field?.setCustomValidity(!name ? 'Escribe tu nombre.' : 'Escribe el mensaje que quieres enviar.');
      field?.reportValidity();
      return;
    }

    submitting.current = true;
    setSending(true);
    setError('');
    try {
      const fingerprint = JSON.stringify([name, email, message]);
      if (request.current?.fingerprint !== fingerprint) request.current = { id: randomUUID(), fingerprint };
      const result = await sendProfessionalContact({ name, email, message, requestId: request.current.id });
      if (result === 'sent') {
        request.current = null;
        setSent(true);
      } else {
        setError(sendErrors[result]);
      }
    } catch {
      setError(sendErrors.unavailable);
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  return (
    <div className="pro-contact" style={publicThemeStyle(theme)}>
      <style>{professionalContactCss}</style>
      <button
        ref={trigger}
        type="button"
        className="pro-contact-trigger"
        aria-haspopup="dialog"
        aria-label="Escríbenos al equipo de HERA"
        onClick={() => {
          dialog.current?.showModal();
          heading.current?.focus();
        }}
      >
        <span className="pro-contact-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" />
          </svg>
        </span>
        <span><small>Equipo HERA</small><strong>Escríbenos</strong></span>
      </button>
      <dialog
        ref={dialog}
        className="pro-contact-dialog"
        aria-labelledby={titleId}
        onClose={() => {
          if (sent) setSent(false);
          trigger.current?.focus();
        }}
      >
        <div className="pro-contact-panel">
          <div className="pro-contact-heading">
            <h2 id={titleId} ref={heading} tabIndex={-1}>{sent ? 'Mensaje enviado' : 'Contacta con HERA'}</h2>
            <button type="button" className="pro-contact-close" aria-label="Cerrar contacto" onClick={() => dialog.current?.close()}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {sent ? (
            <>
              <p className="pro-contact-intro">Te responderemos en el correo que nos has indicado.</p>
              <button type="button" className="pro-contact-action" onClick={() => dialog.current?.close()}>Volver a la página</button>
            </>
          ) : (
            <>
              <p className="pro-contact-intro">Pregúntanos por los planes, el directorio o cómo usar HERA en tu consulta.</p>
              <form method="post" onSubmit={submit}>
                <fieldset className="pro-contact-fields" disabled={sending}>
                  <label>Nombre
                    <input name="name" autoComplete="name" maxLength={100} required onInput={event => event.currentTarget.setCustomValidity('')} />
                  </label>
                  <label>Correo electrónico
                    <input name="email" type="email" autoComplete="email" maxLength={254} required />
                  </label>
                  <label>¿En qué podemos ayudarte?
                    <textarea name="message" rows={3} maxLength={2000} required aria-describedby={messageNoteId} onInput={event => event.currentTarget.setCustomValidity('')} />
                  </label>
                  <p className="pro-contact-note" id={messageNoteId}>Evita incluir datos de pacientes o información clínica.</p>
                </fieldset>
                <p className="pro-contact-note pro-contact-privacy">Usaremos tus datos para responder a tu consulta. <a href="/legal/privacidad" target="_blank" rel="noopener noreferrer">Política de privacidad</a></p>
                {error && <p className="pro-contact-error" role="alert">{error}</p>}
                <button type="submit" className="pro-contact-action" disabled={sending}>{sending ? 'Enviando…' : 'Enviar mensaje'}</button>
                <span role="status" className="pro-contact-status">{sending ? 'Enviando mensaje' : ''}</span>
              </form>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
