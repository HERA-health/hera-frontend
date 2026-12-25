import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { billingService } from '../../../services/billingService';
import { showAppAlert } from '../../../components/common/alert';
import { CreateInvoiceScreen } from '../CreateInvoiceScreen';
import { getProfessionalClientDetail } from '../../../services/professionalService';
import { getPatientDirectory } from '../../../services/patientDirectoryService';
jest.mock('@react-navigation/native', () => ({ useFocusEffect: effect => { const ReactModule=require('react');ReactModule.useEffect(effect,[effect]); } }));
jest.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({theme: require('../../../constants/theme').lightTheme,isDark:false}) }));
jest.mock('../../../components/common/alert',()=>({useAppAlert:()=>({}),showAppAlert:jest.fn()}));
jest.mock('../../../services/professionalService',()=>({getProfessionalClientDetail:jest.fn(),getProfessionalSessionDetail:jest.fn()}));
jest.mock('../../../services/patientDirectoryService',()=>({getPatientDirectory:jest.fn()}));
jest.mock('../../../services/billingService',()=>({billingService:{getInvoice:jest.fn(),createInvoice:jest.fn(),updateInvoice:jest.fn(),sendInvoice:jest.fn(),getConfig:jest.fn(async()=>({applyVat:false,tariffs:[],fiscalName:'Profesional',fiscalNif:'TEST',fiscalAddress:'Madrid'}))}}));
const patient={id:'new-inactive',source:'MANAGED',userId:null,displayName:'Paciente fuera de primera página',user:{id:null,name:'Paciente fuera de primera página',email:'synthetic@example.invalid',userType:'CLIENT'}};
beforeEach(()=>{getPatientDirectory.mockReset().mockResolvedValue({items:[patient],pageInfo:{nextPage:null}});getProfessionalClientDetail.mockReset();});
it('loads the directory on demand and fiscal details only for the selected patient',async()=>{
 getProfessionalClientDetail.mockResolvedValue({...patient,billingDataComplete:true,billingFullName:'Nombre fiscal',billingTaxId:'TEST',billingAddress:'Dirección',billingPostalCode:'28001',billingCity:'Madrid',billingCountry:'España'});
 render(<CreateInvoiceScreen route={{params:{},name:'CreateInvoice',key:'invoice'}} navigation={{navigate:jest.fn(),goBack:jest.fn()}} />);
 await screen.findByText('Nueva factura');expect(getProfessionalClientDetail).not.toHaveBeenCalled();expect(getPatientDirectory).not.toHaveBeenCalled();
 fireEvent.press(screen.getByTestId('managed-session-client-selector'));
 fireEvent.press(await screen.findByLabelText('Paciente fuera de primera página, synthetic@example.invalid'));
 await waitFor(()=>expect(getProfessionalClientDetail).toHaveBeenCalledWith(patient.id,1));
 expect(screen.getByText(/Sin domicilios fiscales/)).toBeTruthy();
 expect(screen.getByText(/derecho fiscal/)).toBeTruthy();
 expect(screen.queryByText(/Dirección, 28001/)).toBeNull();
 fireEvent.press(screen.getByText('Completa'));
 expect(await screen.findByText('Datos completos')).toBeTruthy();
 expect(getProfessionalClientDetail).toHaveBeenCalledTimes(1);
 expect(getPatientDirectory).toHaveBeenCalledTimes(1);
});
it('blocks saving while selected details fail and provides retry',async()=>{
 getProfessionalClientDetail.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(patient);
 render(<CreateInvoiceScreen route={{params:{},name:'CreateInvoice',key:'invoice'}} navigation={{navigate:jest.fn(),goBack:jest.fn()}} />);
 await screen.findByText('Nueva factura');fireEvent.press(screen.getByTestId('managed-session-client-selector'));
 fireEvent.press(await screen.findByLabelText('Paciente fuera de primera página, synthetic@example.invalid'));
 expect(await screen.findByText('No se pudieron consultar los datos del paciente.')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Guardar borrador'})).toBeDisabled();
 fireEvent.press(screen.getByText('Reintentar datos del paciente'));
 await waitFor(()=>expect(getProfessionalClientDetail).toHaveBeenCalledTimes(2));
 await waitFor(()=>expect(screen.queryByText('No se pudieron consultar los datos del paciente.')).toBeNull());
});

it('keeps Spanish cents and the Madrid service date and reports pending delivery',async()=>{
  getProfessionalClientDetail.mockResolvedValue(patient);
  billingService.getConfig.mockResolvedValueOnce({ applyVat: true, vatRate: 10, fiscalName: 'Profesional', fiscalNif: 'TEST', fiscalAddress: 'Madrid', tariffs: [] });
  billingService.createInvoice.mockResolvedValueOnce({ id: 'draft' });
  billingService.sendInvoice.mockResolvedValueOnce({ sentAt: null });
  render(<CreateInvoiceScreen route={{params:{},name:'CreateInvoice',key:'invoice'}} navigation={{navigate:jest.fn(),goBack:jest.fn()}} />);
  await screen.findByText('Nueva factura');
  expect(screen.getByText('Se asignará al emitir')).toBeTruthy();
  expect(screen.queryByText(/^FS-\d{4}-\d+$/)).toBeNull();
  fireEvent.press(screen.getByTestId('managed-session-client-selector'));
  fireEvent.press(await screen.findByLabelText('Paciente fuera de primera página, synthetic@example.invalid'));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Guardar borrador'})).toBeEnabled());
  fireEvent.changeText(screen.getByPlaceholderText('0,00'),'45,45');
  fireEvent.changeText(screen.getByPlaceholderText('DD/MM/AAAA'),'31/02/2026');
  fireEvent.press(screen.getByRole('button',{name:'Guardar borrador'}));
  expect(billingService.createInvoice).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByPlaceholderText('DD/MM/AAAA'),'23/12/2026');
  fireEvent.press(screen.getByRole('button',{name:'Emitir y enviar'}));
  await waitFor(()=>expect(billingService.createInvoice).toHaveBeenCalledWith(expect.objectContaining({
    invoiceKind:'SIMPLIFIED', subtotal:45.45, vatRate:10, baseImponible:41.32, vatAmount:4.13, sessionDate:'2026-12-23T11:00:00.000Z',
  })));
  expect(showAppAlert).toHaveBeenCalledWith(expect.anything(), 'Factura emitida', expect.stringContaining('pendiente'));
});

it('does not reapply tax or substitute the profile VAT when editing a net-price draft',async()=>{
  getProfessionalClientDetail.mockResolvedValue(patient);
  billingService.getInvoice.mockResolvedValueOnce({clientId:patient.id, invoiceKind:'SIMPLIFIED', invoiceNumber:'FS-2026-014',
    concept:'Consulta', sessionDate:'2026-12-22T23:00:00.000Z', ivaIncluded:false, subtotal:45.45, baseImponible:45.45,
    vatRate:10, vatAmount:4.55, total:50});
  billingService.updateInvoice.mockResolvedValueOnce({ id:'draft' });
  render(<CreateInvoiceScreen route={{params:{invoiceId:'draft'},name:'CreateInvoice',key:'invoice'}} navigation={{navigate:jest.fn(),goBack:jest.fn()}} />);
  expect(await screen.findByDisplayValue('45.45')).toBeTruthy();
  expect(screen.getByDisplayValue('23/12/2026')).toBeTruthy();
  fireEvent.press(screen.getByText('Incluye los datos fiscales y domicilios de ambas partes.'));
  expect(screen.getByText(/retirará la reserva anterior \(FS-2026-014\)/)).toBeTruthy();
  fireEvent.press(screen.getByText(/Sin domicilios fiscales por defecto/));
  expect(screen.queryByText(/retirará la reserva anterior/)).toBeNull();
  await waitFor(()=>expect(screen.getByRole('button',{name:'Guardar borrador'})).toBeEnabled());
  fireEvent.press(screen.getByRole('button',{name:'Guardar borrador'}));
  await waitFor(()=>expect(billingService.updateInvoice).toHaveBeenCalledWith('draft',expect.objectContaining({
    ivaIncluded:false, subtotal:45.45, vatRate:10, baseImponible:45.45, vatAmount:4.55,
  })));
});
