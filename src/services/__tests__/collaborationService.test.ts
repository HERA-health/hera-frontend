import { getCollaboration, getConfiguration } from '../collaborationService';

const mockGet = jest.fn();
jest.mock('../api', () => ({ get: (...args: unknown[]) => mockGet(...args) }));
jest.mock('../networkAttention', () => ({ notifyNetworkChanged: jest.fn() }));

it('bloquea respuestas del servidor anterior antes de mostrar la confirmación', async () => {
  mockGet.mockResolvedValueOnce({ data: { versions: [{ status: 'PROPOSED', templateId: 'legacy' }] } });
  await expect(getCollaboration('id')).rejects.toThrow('se están actualizando');
});

it('permite consultar propuestas pendientes de actualización identificadas por la API', async () => {
  const data = { versions: [{ status: 'PROPOSED', needsReissue: true, documents: [] }] };
  mockGet.mockResolvedValueOnce({ data });
  await expect(getCollaboration('id')).resolves.toEqual(data);
  expect(mockGet).toHaveBeenLastCalledWith('/collaborations/id',{params:{terms:'technical'}});
  mockGet.mockResolvedValueOnce({data:[]});
  await getConfiguration();
  expect(mockGet).toHaveBeenLastCalledWith('/collaborations/configuration',{params:{terms:'technical'}});
});
