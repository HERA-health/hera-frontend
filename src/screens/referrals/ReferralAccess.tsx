import React, { useState, useEffect } from 'react';
import { ActivityIndicator, View, Platform } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { AppNavigationProp } from '../../constants/types';
import { acceptDataProcessingAgreement, hasAcceptedCurrentDataProcessingAgreement } from '../../services/clinicalService';
import { WorkflowButton as Button, WorkflowHeading } from './WorkflowUI';
import { PinCodeInput } from '../../components/professional/PinCodeInput';
import { ClinicalPinForm } from '../../components/professional/ClinicalPinForm';
import { ClinicalPinManager } from '../../components/professional/ClinicalPinManager';
import { useClinicalAccessController } from '../../hooks/useClinicalAccessController';
import { getErrorMessage } from '../../constants/errors';
import { ReferralCard, ReferralText } from './ReferralElements';

// The inbox and its detail share the same in-memory access controller.
const ProtectedInline=React.createContext<{token:string|null;gate:React.ReactNode}>({token:null,gate:null});
export function InlineReferralAccess({children}:{children:(token:string)=>React.ReactNode}){
  const {token,gate}=React.useContext(ProtectedInline);
  return <>{token ? children(token) : gate}</>;
}

export function ReferralClinicalAccess({ children, overview }: { overview?: React.ReactNode; children: (token: string) => React.ReactNode }) {
  const [error, setError] = useState(''); const [pin, setPin] = useState('');
  const access = useClinicalAccessController({ onAccessLost: setError, requireActivity:true });
  const navigation = useNavigation<AppNavigationProp>();
  const [accepting, setAccepting] = useState(false);
  const focused=useIsFocused();
  const {token,markActivity}=access;
  useEffect(()=>{
    if(!focused || !token || Platform.OS!=='web' || typeof document==='undefined') return;
    const interact=(event:Event)=>{
      if(document.visibilityState!=='hidden' && event.isTrusted) markActivity();
    };
    const types=['keydown','wheel','pointerdown','touchstart','input'];
    for(const type of types) document.addEventListener(type,interact,{capture:true,passive:true});
    return ()=>{for(const type of types) document.removeEventListener(type,interact,true);};
  },[token,markActivity,focused]);
  const unlock = async () => {
    setError('');
    try { await access.unlockClinicalArea(pin); setPin(''); } catch (err) { setError(getErrorMessage(err, 'No se pudo desbloquear el acceso.')); }
  };
  const gate=access.statusLoading ? <ActivityIndicator accessibilityLabel="Comprobando acceso protegido" /> : <ReferralCard style={{ width: "100%", maxWidth: 620, alignSelf: "center" }}><WorkflowHeading icon="lock-closed-outline" title="Propuesta protegida" /><ReferralText>Usa tu PIN clínico para preparar o revisar la información de una derivación.</ReferralText>
    {error ? <ReferralText error>{error}</ReferralText> : null}
    {!access.accessStatus ? <Button onPress={() => void access.loadStatus()}>Reintentar</Button>
      : access.accessStatus.hasPin && !hasAcceptedCurrentDataProcessingAgreement(access.accessStatus) ? <><ReferralText>Revisa el encargo de tratamiento vigente para continuar con el acceso protegido.</ReferralText><Button variant="ghost" onPress={() => navigation.navigate('LegalDocument', { documentKey: 'PROFESSIONAL_DATA_PROCESSING_TERMS', version: access.accessStatus?.currentDataProcessingAgreementVersion })}>Leer encargo de tratamiento</Button><Button loading={accepting} onPress={() => { if (accepting) return; setAccepting(true); setError(''); void acceptDataProcessingAgreement(access.accessStatus?.currentDataProcessingAgreementVersion).then(() => access.loadStatus()).catch(err => setError(getErrorMessage(err, 'No se pudo registrar la aceptación.'))).finally(() => setAccepting(false)); }}>Aceptar encargo y continuar</Button></>
      : !access.accessStatus.hasPin ? <ClinicalPinForm mode="setup" onForgot={() => setError('Configura tu PIN para continuar.')} onCompleted={() => void access.loadStatus()} />
      : <><PinCodeInput value={pin} onChange={setPin} label="PIN clínico" /><Button loading={access.accessSubmitting} disabled={pin.length !== 6} onPress={() => void unlock()}>Desbloquear</Button><ClinicalPinManager compact /></>}
  </ReferralCard>;
  const active=focused && !access.statusLoading ? token : null;
  return <View style={{flex:1}} onTouchStart={markActivity} onPointerDown={markActivity}>
    {overview ? <ProtectedInline.Provider value={{token:active,gate}}>{overview}</ProtectedInline.Provider>
      : active ? children(active) : focused ? gate : null}
  </View>;
}
