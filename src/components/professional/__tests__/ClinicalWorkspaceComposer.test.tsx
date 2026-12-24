jest.mock('../../../utils/secureRandom', () => ({ createSecureRandomUuid: () => 'test-operation-key' }));
import React from 'react';
import { Linking, Platform } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as picker from 'expo-document-picker';
import { ClinicalWorkspaceComposer } from '../ClinicalWorkspaceComposer';
import { PatientSessionPicker } from '../patient-detail/PatientSessionPicker';
import * as clinical from '../../../services/clinicalService';
import { lightTheme } from '../../../constants/theme';
import { useTheme } from '../../../contexts/ThemeContext';
import type { Client } from '../../../services/professionalService';

jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: jest.fn() }));
jest.mock('../../../services/patientDetailService', () => ({ getPatientSessions: jest.fn() }));
jest.mock('../../../services/clinicalService', () => ({ requestClinicalNoteDraft: jest.fn(), createClinicalNote: jest.fn(), updateClinicalNote: jest.fn(), uploadClinicalDocument: jest.fn(), saveClinicalExercise: jest.fn(), isClinicalSaveUncertain: jest.fn(() => false), getClinicalContentHistory: jest.fn() }));
jest.mock('../../../services/clinicalFileCache', () => ({ ownClinicalAsset: (asset: unknown) => asset, releaseClinicalAssets: jest.fn(), discardClinicalPickerCopies: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
const client: Client = { id: 'patient-1', userId: null, source: 'MANAGED', user: { id: null, name: 'Paciente', userType: 'CLIENT', email: 'patient@example.test' } };
const saved: clinical.ClinicalNote = { id: 'note-1', content: 'Seguimiento', createdAt: '2026-10-19T10:00:00Z', updatedAt: '2026-10-19T10:00:00Z' };
const document: clinical.ClinicalDocument = { id: 'doc-1', fileName: 'uno.pdf', mimeType: 'application/pdf', uploadedAt: '2026-10-19T10:00:00Z', sizeBytes: 100, category: 'NOTE_ATTACHMENT' };
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useTheme).mockReturnValue({ theme: lightTheme, isDark: false, mode: 'light', setMode: jest.fn() });
});

test('a partial attachment failure retries only pending files and keeps the existing note', async () => {
  const onSaved = jest.fn(), onError = jest.fn();
  jest.mocked(picker.getDocumentAsync).mockResolvedValue({ canceled: false, assets: [
    { uri: 'one', name: 'uno.pdf', size: 100, lastModified: 0, mimeType: 'application/pdf' }, { uri: 'two', name: 'dos.pdf', size: 100, lastModified: 0, mimeType: 'application/pdf' },
  ] });
  jest.mocked(clinical.createClinicalNote).mockResolvedValue(saved);
  jest.mocked(clinical.updateClinicalNote).mockResolvedValue(saved);
  jest.mocked(clinical.uploadClinicalDocument).mockResolvedValueOnce(document).mockRejectedValueOnce(new Error('Carga interrumpida')).mockResolvedValueOnce({ ...document, id: 'doc-2', fileName: 'dos.pdf' });
  render(<ClinicalWorkspaceComposer notesEnabled client={client} token="unlocked" draft={{ kind: 'NOTE' }} onSaved={onSaved} onError={onError} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'Seguimiento');
  fireEvent.press(screen.getByText('Adjuntar archivos'));
  await screen.findByText('dos.pdf');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText(/El texto está guardado/);
  expect(screen.queryByText('Organizar con el Asistente HERA')).toBeNull();
  expect(onSaved).not.toHaveBeenCalled(); expect(clinical.createClinicalNote).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('uno.pdf')).toBeNull(); expect(screen.getByText('dos.pdf')).toBeTruthy();
  fireEvent.press(screen.getByText('Reintentar pendientes'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(clinical.createClinicalNote).toHaveBeenCalledTimes(1);
  expect(jest.mocked(clinical.uploadClinicalDocument).mock.calls.map(call => call[1].fileName)).toEqual(['uno.pdf', 'dos.pdf', 'dos.pdf']);
  expect(clinical.uploadClinicalDocument).toHaveBeenLastCalledWith(client.id, expect.objectContaining({ fileName: 'dos.pdf' }), 'unlocked', 'NOTE_ATTACHMENT', undefined, { noteId: saved.id });
});

test('a failed note save retains its text and never uploads files', async () => {
  jest.mocked(clinical.createClinicalNote).mockRejectedValue(new Error('Sesión clínica caducada'));
  render(<ClinicalWorkspaceComposer client={client} token="expired" draft={{ kind: 'NOTE' }} onSaved={jest.fn()} onError={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'No perder este borrador');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText('Sesión clínica caducada');
  expect(screen.getByDisplayValue('No perder este borrador')).toBeTruthy();
  expect(clinical.uploadClinicalDocument).not.toHaveBeenCalled();
});

test('an unsuccessful edit never claims that the new text was saved', async () => {
  jest.mocked(clinical.updateClinicalNote).mockRejectedValue(new Error('No se pudo actualizar'));
  render(<ClinicalWorkspaceComposer client={client} token="unlocked" draft={{ kind: 'NOTE', note: saved }} onSaved={jest.fn()} onError={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'Cambios todavía sin guardar');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText('No se pudo actualizar');
  expect(screen.queryByText(/El texto está guardado/)).toBeNull();
  expect(screen.getByDisplayValue('Cambios todavía sin guardar')).toBeTruthy();
});

test('retrying pending files does not rewrite already-saved text', async () => {
  jest.mocked(picker.getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ uri: 'one', name: 'uno.pdf', size: 100, lastModified: 0 }] });
  jest.mocked(clinical.createClinicalNote).mockResolvedValue(saved);
  jest.mocked(clinical.uploadClinicalDocument).mockRejectedValueOnce(new Error('Carga interrumpida')).mockResolvedValueOnce(document);
  const changed = jest.fn(), completed = jest.fn();
  render(<ClinicalWorkspaceComposer client={client} token="unlocked" draft={{ kind: 'NOTE' }} onSaved={completed} onChanged={changed} onError={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'Seguimiento');
  fireEvent.press(screen.getByText('Adjuntar archivos'));
  await screen.findByText('uno.pdf');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText(/El texto está guardado/);
  expect(changed).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByText('Reintentar pendientes'));
  await waitFor(() => expect(completed).toHaveBeenCalledTimes(1));
  expect(clinical.updateClinicalNote).not.toHaveBeenCalled();
});


test('an uncertain creation retries the same operation and preserves the draft', async () => {
  jest.mocked(clinical.isClinicalSaveUncertain).mockReturnValue(true);
  jest.mocked(clinical.createClinicalNote).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(saved);
  const onSaved = jest.fn();
  render(<ClinicalWorkspaceComposer notesEnabled client={client} token="unlocked" draft={{ kind: 'NOTE' }} onSaved={onSaved} onError={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'Seguimiento');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText(/No hemos podido confirmar/);
  expect(screen.queryByText('Organizar con el Asistente HERA')).toBeNull();
  expect(screen.getByLabelText('Contenido de la nota').props.editable).toBe(false);
  const firstKey = jest.mocked(clinical.createClinicalNote).mock.calls[0][4];
  fireEvent.press(screen.getByText('Comprobar y reintentar guardado'));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(jest.mocked(clinical.createClinicalNote).mock.calls[1][4]).toBe(firstKey);
  expect(firstKey).toBeTruthy();
});

test('a conflicting edit retains the draft until the specialist reviews the current version', async () => {
  jest.mocked(clinical.isClinicalSaveUncertain).mockReturnValue(false);
  jest.mocked(clinical.updateClinicalNote).mockRejectedValueOnce(Object.assign(new Error('Contenido modificado'), { code: 'CLINICAL_VERSION_CONFLICT' })).mockResolvedValueOnce({ ...saved, content: 'Mi borrador' });
  jest.mocked(clinical.getClinicalContentHistory).mockResolvedValue({ current: { updatedAt: '2026-10-19T11:00:00.000Z', title: null, content: 'Otra edición guardada' }, items: [], nextCursor: null });
  const onSaved = jest.fn();
  render(<ClinicalWorkspaceComposer client={client} token="unlocked" draft={{ kind: 'NOTE', note: saved }} onSaved={onSaved} onError={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'Mi borrador');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText('Otra edición guardada');
  expect(screen.getByDisplayValue('Mi borrador')).toBeTruthy();
  fireEvent.press(screen.getByText('He revisado los cambios; continuar editando'));
  fireEvent.press(screen.getByText('Guardar nota'));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(jest.mocked(clinical.updateClinicalNote).mock.calls[1][3]).toBe('2026-10-19T11:00:00.000Z');
});


test('recovering a save changed afterwards does not silently adopt a newer version for an old draft', async () => {
  jest.mocked(clinical.createClinicalNote).mockResolvedValueOnce({ ...saved, content: 'Cambio posterior', updatedAt: '2026-10-19T12:00:00.000Z' });
  const completed = jest.fn();
  render(<ClinicalWorkspaceComposer client={client} token="unlocked" draft={{ kind: 'NOTE' }} onSaved={completed} onError={jest.fn()} />);
  fireEvent.changeText(screen.getByLabelText('Contenido de la nota'), 'Mi borrador original');
  fireEvent.press(screen.getByText('Guardar nota'));
  await screen.findByText('Cambio posterior');
  expect(screen.getByDisplayValue('Mi borrador original')).toBeTruthy();
  expect(completed).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Guardar nota' })).toBeDisabled();
});

describe('Asistente HERA · revisión de notas', () => {
  const request = jest.mocked(clinical.requestClinicalNoteDraft);
  const original = '  No hizo el registro. Quizá el jueves.  ';
  const proposal = 'Pendiente\nNo hizo el registro. Quizá el jueves.';
  const props = { client, token: 'unlocked', notesEnabled: true, draft: { kind: 'NOTE' as const }, onSaved: jest.fn(), onError: jest.fn() };
  const editor = () => screen.getByLabelText('Contenido de la nota');
  const press = (label: string) => fireEvent.press(screen.getByText(label));
  function generate() {
    fireEvent.changeText(editor(), original);
    press('Organizar con el Asistente HERA');
    press('Generar borrador');
  }
  function deferred() {
    let finish!: (value: string) => void;
    request.mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve; }));
    return () => act(async () => { finish(proposal); });
  }
  beforeEach(() => {
    request.mockReset().mockResolvedValue(proposal);
    jest.mocked(clinical.isClinicalSaveUncertain).mockReturnValue(false);
  });

  test('Consulting privacy never sends the note or any identifier', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('offline'));
    try {
      render(<ClinicalWorkspaceComposer {...props} />);
      fireEvent.changeText(editor(), original);
      press('Organizar con el Asistente HERA');
      fireEvent.press(screen.getByRole('link', { name: 'Cómo se trata el texto de la nota' }));
      const url = 'https://www.health-hera.com/legal/hera-ia';
      expect(await screen.findByText(url)).toBeTruthy();
      expect(open).toHaveBeenCalledWith(url);
      expect(request).not.toHaveBeenCalled();
      expect(editor().props.value).toBe(original);
    } finally { open.mockRestore(); }
  });

  test('Web opens the public privacy page without the clinical referrer or window access', () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web');
    const previous = Object.getOwnPropertyDescriptor(window, 'open');
    const open = jest.fn();
    Object.defineProperty(window, 'open', { configurable: true, value: open });
    try {
      render(<ClinicalWorkspaceComposer {...props} />);
      fireEvent.changeText(editor(), original);
      press('Organizar con el Asistente HERA');
      press('Cómo se trata el texto de la nota');
      expect(open).toHaveBeenCalledWith('https://www.health-hera.com/legal/hera-ia', '_blank', 'noopener,noreferrer');
      expect(request).not.toHaveBeenCalled();
    } finally {
      os.restore();
      if (previous) Object.defineProperty(window, 'open', previous);
      else Reflect.deleteProperty(window, 'open');
    }
  });

  test('N-06. Only edited body is applied, keeping tags, session, version, title and attachment queue', async () => {
    const note = { ...saved, sessionId: 'session', title: 'Título', tags: ['Etiqueta'], type: 'FOLLOW_UP' as const };
    jest.mocked(picker.getDocumentAsync).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'one', name: 'uno.pdf', size: 100, lastModified: 0 }] });
    jest.mocked(clinical.uploadClinicalDocument).mockResolvedValueOnce(document);
    jest.mocked(clinical.updateClinicalNote).mockResolvedValueOnce({ ...note, content: 'Revisión' });
    render(<ClinicalWorkspaceComposer {...props} draft={{ kind: 'NOTE', note }} />);
    press('Adjuntar archivos');
    await screen.findByText('uno.pdf');
    generate();
    const result = await screen.findByLabelText('Borrador editable');
    expect(request).toHaveBeenCalledWith(client.id, 'unlocked', { content: original, action: 'organize', noteId: saved.id,
      sessionId: note.sessionId, expectedUpdatedAt: saved.updatedAt }, expect.anything());
    fireEvent.changeText(result, 'Revisión');
    press('Aplicar borrador');
    expect(editor().props.value).toBe('Revisión');
    expect(screen.getByText(/Borrador aplicado/)).toBeTruthy();
    expect(clinical.updateClinicalNote).not.toHaveBeenCalled();
    press('Guardar nota');
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(clinical.updateClinicalNote).toHaveBeenCalledWith(note.id, 'Revisión', 'unlocked', note.updatedAt,
      'test-operation-key', { title: note.title, tags: note.tags, type: note.type });
    expect(clinical.uploadClinicalDocument).toHaveBeenCalledWith(client.id, expect.anything(), 'unlocked', 'NOTE_ATTACHMENT', undefined, { noteId: note.id });
  });

  test('N-06. Changing metadata never drops an edited proposal or the ability to undo it', async () => {
    render(<ClinicalWorkspaceComposer {...props} />);
    generate();
    fireEvent.changeText(await screen.findByLabelText('Borrador editable'), 'Edición revisada');
    fireEvent.changeText(screen.getByLabelText('Título de la nota'), 'Seguimiento');
    expect(screen.getByDisplayValue('Edición revisada')).toBeTruthy();
    press('Aplicar borrador');
    fireEvent.changeText(screen.getByLabelText('Etiquetas de la nota'), 'etiqueta');
    press('Deshacer');
    expect(editor().props.value).toBe(original);
    expect(screen.getByDisplayValue('Seguimiento')).toBeTruthy();
    expect(screen.getByDisplayValue('etiqueta')).toBeTruthy();
  });

  test('A discarded draft explains the check and preserves the editable original without resending', async () => {
    request.mockRejectedValueOnce({ code: 'CLINICAL_AI_REJECTED' });
    render(<ClinicalWorkspaceComposer {...props} />);
    generate();
    await screen.findByText(/ha descartado el borrador/);
    expect(editor().props.value).toBe(original);
    expect(screen.queryByLabelText('Borrador editable')).toBeNull();
    press('Volver al editor');
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Guardar nota' })).toBeEnabled();
    expect(clinical.createClinicalNote).not.toHaveBeenCalled();
  });

  test('N-02. An identical result needs no comparison and leaves the original intact', async () => {
    request.mockResolvedValueOnce(original.trim());
    render(<ClinicalWorkspaceComposer {...props} />);
    generate();
    await screen.findByText(/El Asistente HERA no propone cambios/);
    expect(editor().props.value).toBe(original);
    expect(screen.queryByLabelText('Borrador editable')).toBeNull();
    expect(screen.queryByText('Aplicar borrador')).toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar nota' })).toBeEnabled();
    expect(clinical.createClinicalNote).not.toHaveBeenCalled();
    press('Organizar con el Asistente HERA');
    expect(screen.queryByText(/no propone cambios/)).toBeNull();
    expect(screen.getByText('Generar borrador')).toBeTruthy();
  });

  test('N-07. Never available on an exercise, read-only record or missing capability', () => {
    const view = render(<ClinicalWorkspaceComposer {...props} draft={{ kind: 'EXERCISE' }} />);
    expect(screen.queryByText('Organizar con el Asistente HERA')).toBeNull();
    view.rerender(<ClinicalWorkspaceComposer {...props} readOnly />);
    expect(screen.queryByText('Organizar con el Asistente HERA')).toBeNull();
    view.rerender(<ClinicalWorkspaceComposer {...props} notesEnabled={false} />);
    expect(screen.queryByText('Organizar con el Asistente HERA')).toBeNull();
  });

  test('N-05. Options are discoverable before typing but never send empty text or duplicate a request', async () => {
    const finish = deferred();
    render(<ClinicalWorkspaceComposer {...props} />);
    expect(screen.getByText('Contenido de la nota (obligatorio)')).toBeTruthy();
    expect(screen.getByText('Título (opcional)')).toBeTruthy();
    expect(screen.getByText('Etiquetas (opcionales)')).toBeTruthy();
    press('Organizar con el Asistente HERA');
    expect(screen.queryByText(/Al generar el borrador, OpenAI/)).toBeNull();
    expect(screen.getByText('Escribe tus apuntes arriba para generar el borrador.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Cómo se trata el texto de la nota' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Generar borrador' })).toBeDisabled();
    fireEvent.changeText(editor(), '   ');
    press('Generar borrador');
    expect(request).not.toHaveBeenCalled();
    fireEvent.changeText(editor(), original);
    expect(screen.queryByText(/Escribe tus apuntes arriba/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Cómo se trata el texto de la nota' })).toBeTruthy();
    const generateButton = screen.getByRole('button', { name: 'Generar borrador' });
    act(() => { fireEvent.press(generateButton); fireEvent.press(generateButton); });
    expect(request).toHaveBeenCalledTimes(1);
    await finish();
    expect(screen.getByLabelText('Borrador editable').props.value).toBe(proposal);
  });

  test('N-05. Pasting too much keeps every character and blocks saving and sending until corrected', () => {
    render(<ClinicalWorkspaceComposer {...props} />);
    const text = 'x'.repeat(10001);
    expect(editor().props.maxLength).toBeUndefined();
    fireEvent.changeText(editor(), text);
    press('Organizar con el Asistente HERA');
    expect(editor().props.value).toBe(text);
    expect(screen.getByText(/supera los 10.000 caracteres/)).toBeTruthy();
    for (const name of ['Generar borrador', 'Guardar nota']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
      press(name);
    }
    expect(request).not.toHaveBeenCalled();
    expect(clinical.createClinicalNote).not.toHaveBeenCalled();
    fireEvent.changeText(editor(), text.slice(1));
    expect(screen.getByRole('button', { name: 'Generar borrador' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Guardar nota' })).toBeEnabled();
  });

  test('N-07. Local demonstration has separate state, no patient input, no request and no save', () => {
    const os = jest.replaceProperty(Platform, 'OS', 'web');
    const location = Object.getOwnPropertyDescriptor(window, 'location');
    const setHost = (hostname: string) => Object.defineProperty(window, 'location', { configurable: true, value: { hostname } });
    const manual = { ...props, notesEnabled: false };
    try {
      setHost('localhost');
      const view = render(<ClinicalWorkspaceComposer {...manual} />);
      fireEvent.changeText(editor(), 'TEXTO PRIVADO');
      fireEvent.changeText(screen.getByLabelText('Título de la nota'), 'TÍTULO PRIVADO');
      press('Asistente HERA · Ver ejemplo');
      expect(screen.queryByDisplayValue(/PRIVADO/)).toBeNull();
      expect(screen.queryByText('Guardar nota')).toBeNull();
      for (const [action, result] of [['Organizar por apartados', 'Evolución'],
        ['Mejorar redacción', 'Ayer le costó un poco decirlo y al final lo dijo.'], ['Corregir ortografía', 'Se ha revisado']]) {
        press(action);
        press('Ver borrador de ejemplo');
        const draft = screen.getByLabelText('Borrador editable');
        expect(draft.props.value).toContain(result);
        fireEvent.changeText(draft, 'Cambio de ejemplo');
        press('Aplicar al ejemplo');
        expect(screen.getByText('Cambio de ejemplo')).toBeTruthy();
        press('Deshacer');
      }
      press('Volver a mi nota');
      expect(editor().props.value).toBe('TEXTO PRIVADO');
      expect(screen.getByLabelText('Título de la nota').props.value).toBe('TÍTULO PRIVADO');
      expect(request).not.toHaveBeenCalled();
      expect(clinical.createClinicalNote).not.toHaveBeenCalled();
      expect(clinical.updateClinicalNote).not.toHaveBeenCalled();
      view.rerender(<ClinicalWorkspaceComposer {...manual} readOnly />);
      expect(screen.queryByText('Asistente HERA · Ver ejemplo')).toBeNull();
      view.rerender(<ClinicalWorkspaceComposer {...manual} draft={{ kind: 'EXERCISE' }} />);
      expect(screen.queryByText('Asistente HERA · Ver ejemplo')).toBeNull();
      setHost('app.example.test');
      view.rerender(<ClinicalWorkspaceComposer {...manual} />);
      expect(screen.queryByText('Asistente HERA · Ver ejemplo')).toBeNull();
    } finally {
      os.restore();
      if (location) Object.defineProperty(window, 'location', location);
      else Reflect.deleteProperty(window, 'location');
    }
  });

  test('N-08. Discard, enforce length, undo exactly once and release undo on subsequent edits', async () => {
    render(<ClinicalWorkspaceComposer {...props} />);
    generate();
    await screen.findByLabelText('Borrador editable');
    press('Descartar');
    expect(editor().props.value).toBe(original);
    generate();
    const field = await screen.findByLabelText('Borrador editable');
    for (const invalid of [' ', 'x'.repeat(10001)]) {
      fireEvent.changeText(field, invalid);
      expect(screen.getByRole('button', { name: 'Aplicar borrador' })).toBeDisabled();
    }
    fireEvent.changeText(field, proposal);
    press('Aplicar borrador');
    press('Deshacer');
    expect(editor().props.value).toBe(original);
    expect(screen.queryByText('Deshacer')).toBeNull();
    generate();
    await screen.findByLabelText('Borrador editable');
    press('Aplicar borrador');
    fireEvent.changeText(editor(), 'Edición posterior');
    expect(screen.queryByText('Deshacer')).toBeNull();
    expect(clinical.createClinicalNote).not.toHaveBeenCalled();
  });

  test.each(['typing','saving','cancel','unmount','patient','token','permission','session','version','title'])(
    'N-09/C. Even a transport ignoring abort cannot publish after %s', async which => {
      const finish = deferred();
      const view = render(<ClinicalWorkspaceComposer {...props} />);
      generate();
      const signal = request.mock.calls[0][3];
      expect(screen.queryByText('Generar borrador')).toBeNull();
      if (which === 'typing') {
        fireEvent.changeText(editor(), 'Cambio');
        fireEvent.changeText(editor(), original);
      }
      if (which === 'saving') {
        jest.mocked(clinical.createClinicalNote).mockRejectedValueOnce(new Error('Fallo de guardado'));
        press('Guardar nota');
        await screen.findByText('Fallo de guardado');
        expect(clinical.createClinicalNote).toHaveBeenCalledWith(client.id, original.trim(), props.token, undefined, expect.anything(), expect.anything());
      }
      if (which === 'cancel') press('Cancelar generación');
      if (which === 'unmount') view.unmount();
      if (which === 'patient') view.rerender(<ClinicalWorkspaceComposer {...props} client={{ ...client, id: 'other' }} />);
      if (which === 'token') view.rerender(<ClinicalWorkspaceComposer {...props} token="other" />);
      if (which === 'permission') view.rerender(<ClinicalWorkspaceComposer {...props} notesEnabled={false} />);
      if (which === 'title') fireEvent.changeText(screen.getByLabelText('Título de la nota'), 'Otro título');
      if (which === 'session') fireEvent(screen.UNSAFE_getByType(PatientSessionPicker), 'select', 'other-session');
      if (which === 'version') {
        view.unmount();
        render(<ClinicalWorkspaceComposer {...props} draft={{ kind: 'NOTE', note: saved }} />);
      }
      expect(signal.aborted).toBe(true);
      await finish();
      expect(request).toHaveBeenCalledTimes(1);
      if (which === 'unmount') {
        expect(view.toJSON()).toBeNull();
        return;
      }
      expect(screen.queryByLabelText('Borrador editable')).toBeNull();
      expect(editor().props.value).toBe(which === 'version' ? saved.content : original);
    });

  test.each(['Mejorar redacción', 'Corregir ortografía'])('N-08. %s shows a local comparison and updates it while editing', async action => {
    const source = 'Dice que que duerme mal.';
    request.mockResolvedValueOnce('Refiere que duerme mal.');
    render(<ClinicalWorkspaceComposer {...props} />);
    fireEvent.changeText(editor(), source);
    press('Organizar con el Asistente HERA');
    press(action);
    press('Generar borrador');
    const field = await screen.findByLabelText('Borrador editable');
    press('Ver cambios');
    expect(screen.getByLabelText(/Se elimina «Dice».*Se añade «Refiere»/)).toBeTruthy();
    fireEvent.changeText(field, 'Indica que duerme mal.');
    expect(screen.getByLabelText(/Se añade «Indica»/)).toBeTruthy();
    expect(screen.queryByLabelText(/Se añade «Refiere»/)).toBeNull();
    expect(editor().props.value).toBe(source);
    press('Ocultar cambios');
    expect(screen.queryByLabelText(/Se añade/)).toBeNull();
    press('Aplicar borrador');
    expect(editor().props.value).toBe('Indica que duerme mal.');
    press('Deshacer');
    expect(editor().props.value).toBe(source);
    expect(request).toHaveBeenCalledTimes(1);
    expect(clinical.createClinicalNote).not.toHaveBeenCalled();
  });

  test('N-08. Extensive edits keep the two texts available without a long list of highlights', async () => {
    request.mockResolvedValueOnce('uno '.repeat(1300));
    render(<ClinicalWorkspaceComposer {...props} />);
    fireEvent.changeText(editor(), 'dos '.repeat(1300));
    press('Organizar con el Asistente HERA');
    press('Mejorar redacción');
    press('Generar borrador');
    await screen.findByLabelText('Borrador editable');
    press('Ver cambios');
    expect(screen.getByText(/demasiados cambios/)).toBeTruthy();
    fireEvent.changeText(editor(), 'Nuevo texto');
    expect(screen.queryByText(/demasiados cambios/)).toBeNull();
    expect(screen.queryByLabelText('Borrador editable')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  test('N-08. Comparing, discarding and editing never remount the original field', async () => {
    render(<ClinicalWorkspaceComposer {...props} />);
    const field = editor();
    generate();
    const draft = await screen.findByLabelText('Borrador editable');
    expect(editor()).toBe(field);
    fireEvent(draft, 'contentSizeChange', { nativeEvent: { contentSize: { height: 440 } } });
    expect(screen.getByText(/Desplázate dentro del borrador/)).toBeTruthy();
    press('Descartar');
    expect(editor()).toBe(field);
    generate();
    await screen.findByLabelText('Borrador editable');
    fireEvent.changeText(field, 'Texto modificado');
    expect(editor()).toBe(field);
    expect(screen.queryByLabelText('Borrador editable')).toBeNull();
    expect(screen.queryByText(/Desplázate dentro del borrador/)).toBeNull();
  });

  test('N-09/D. A second request is never displaced by the earlier one', async () => {
    const first = deferred();
    render(<ClinicalWorkspaceComposer {...props} />);
    generate();
    press('Cancelar generación');
    request.mockResolvedValueOnce('Segunda propuesta');
    generate();
    await screen.findByDisplayValue('Segunda propuesta');
    await first();
    expect(screen.getByDisplayValue('Segunda propuesta')).toBeTruthy();
    press('Guardar original');
    expect(jest.mocked(clinical.createClinicalNote).mock.calls[0][1]).toBe(original.trim());
    await act(async () => {});
  });

  test('N-10. Restoring the initial text after a conflict still saves against the reviewed version', async () => {
    const updatedAt = '2026-10-19T11:00:00Z';
    request.mockRejectedValueOnce(Object.assign(new Error('Conflict'), { code: 'CLINICAL_VERSION_CONFLICT' }));
    jest.mocked(clinical.getClinicalContentHistory).mockResolvedValueOnce({ current: {
      updatedAt, title: null, content: 'Versión paralela' }, items: [], nextCursor: null });
    jest.mocked(clinical.updateClinicalNote).mockResolvedValueOnce({ ...saved, updatedAt });
    render(<ClinicalWorkspaceComposer {...props} draft={{ kind: 'NOTE', note: saved }} />);
    generate();
    await screen.findByText('Versión paralela');
    press('He revisado los cambios; continuar editando');
    fireEvent.changeText(editor(), saved.content);
    press('Guardar nota');
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(clinical.updateClinicalNote).toHaveBeenCalledTimes(1);
    expect(clinical.updateClinicalNote).toHaveBeenCalledWith(
      saved.id, saved.content, props.token, updatedAt, 'test-operation-key', expect.anything());
  });

  test('N-10. A generation conflict keeps the local text and requires version review', async () => {
    request.mockRejectedValueOnce(Object.assign(new Error('Conflict'), { code: 'CLINICAL_VERSION_CONFLICT' }));
    jest.mocked(clinical.getClinicalContentHistory).mockResolvedValueOnce({ current: {
      updatedAt: '2026-10-19T11:00:00Z', title: null, content: 'Versión paralela' }, items: [], nextCursor: null });
    render(<ClinicalWorkspaceComposer {...props} draft={{ kind: 'NOTE', note: saved }} />);
    generate();
    await screen.findByText('Versión paralela');
    expect(editor().props.value).toBe(original);
    expect(screen.getByRole('button', { name: 'Guardar nota' })).toBeDisabled();
    expect(screen.queryByText('Organizar con el Asistente HERA')).toBeNull();
  });

  test.each([['Organizar por apartados','organize'],['Corregir ortografía','proofread'],['Mejorar redacción','rewrite']])(
    'N-12. %s sends only on generation, without an acceptance step, and keeps the original editable on failure', async (label, action) => {
      request.mockRejectedValueOnce(new Error('PRIVATE'));
      render(<ClinicalWorkspaceComposer {...props} />);
      fireEvent.changeText(editor(), original);
      press('Organizar con el Asistente HERA');
      press(label);
      expect(request).not.toHaveBeenCalled();
      expect(screen.queryByRole('checkbox')).toBeNull();
      press('Generar borrador');
      await screen.findByText(/apuntes siguen aquí/);
      expect(request).toHaveBeenCalledTimes(1);
      expect(request.mock.calls[0][2]).toEqual({ action, content: original });
      expect(screen.queryByText(/PRIVATE/)).toBeNull();
      expect(editor().props.value).toBe(original);
      expect(editor().props.editable).toBe(true);
    });
});
