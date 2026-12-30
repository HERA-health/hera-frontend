import { legalProofs } from './legalService';
import { RegistrationPhoneError } from '../utils/registrationPhone';
import api, { logoutServerSession, setAuthSession } from './api';
import { getErrorMessage, hasResponseData } from '../constants/errors';
import { invalidateSpecialistsCache } from './specialistsService';
import { buildImageFormData, type UploadAsset } from '../utils/multipartUpload';
import { clearPersistedClinicalAccessSession } from './secureSessionStorage';
import { Platform } from 'react-native';
import type { LegalDocumentKey } from '../constants/legal';
import type { LegalAcceptanceStatus } from './legalService';
import { PASSWORD_REQUIREMENTS_MESSAGE } from '../utils/validation';

export type BackendUserType = 'CLIENT' | 'PROFESSIONAL' | 'CLINIC';
export type PublicAuthUserType = BackendUserType;

const AUTH_REQUEST_TIMEOUT_MS = 30000;
const authRequestConfig = { timeout: AUTH_REQUEST_TIMEOUT_MS };

export interface AuthResponse {
  token: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    name: string;
    userType: BackendUserType;
    phone?: string | null;
    birthDate?: string | null;
    gender?: string | null;
    occupation?: string | null;
    avatar?: string | null;
    emailVerified?: boolean;
    isAdmin?: boolean;
    specialist?: {
      verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | null;
      verificationSubmittedAt?: string | null;
    };
  };
  legalStatus?: LegalAcceptanceStatus;
  verificationEmailSent?: boolean;
}

type AuthUserPayload = AuthResponse['user'];

export interface RegisterData {
  email: string;
  password: string;
  name: string;
  userType: BackendUserType;
  acceptedLegalDocumentKeys: LegalDocumentKey[];
  acceptedLegalDocuments?: ReturnType<typeof legalProofs>;
  productUpdatesOptOut?: boolean;
  clinicCommercialName?: string;
  phone?: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface GoogleAuthData {
  idToken: string;
  userType?: PublicAuthUserType;
  expectedUserType?: PublicAuthUserType;
  acceptedLegalDocumentKeys?: LegalDocumentKey[];
  acceptedLegalDocuments?: ReturnType<typeof legalProofs>;
  productUpdatesOptOut?: boolean;
  clinicCommercialName?: string;
  phone?: string;
}

const getClientPlatform = (): 'web' | 'mobile' => (Platform.OS === 'web' ? 'web' : 'mobile');
const normalizeEmail = (value: string): string => value.trim().toLowerCase();

const getGoogleUserTypeMismatchMessage = (
  expectedUserType?: PublicAuthUserType
): string => {
  if (expectedUserType === 'PROFESSIONAL') {
    return 'Esta cuenta de Google está registrada como paciente o clínica. Entra desde el acceso correcto o usa otra cuenta de Google para acceder como profesional.';
  }

  if (expectedUserType === 'CLINIC') {
    return 'Esta cuenta de Google está registrada como paciente o profesional. Entra desde el acceso correcto o usa otra cuenta de Google para acceder como clínica.';
  }

  return 'Esta cuenta de Google está registrada como profesional o clínica. Entra desde el acceso correcto o usa otra cuenta de Google para acceder como paciente.';
};

/**
 * Register a new user
 */
export const register = async (data: RegisterData): Promise<AuthResponse> => {
  try {
    const response = await api.post<{ success: boolean; data: AuthResponse }>(
      '/auth/register',
      {
        ...data,
        ...(data.acceptedLegalDocumentKeys ? { acceptedLegalDocuments: data.acceptedLegalDocuments ?? legalProofs(data.acceptedLegalDocumentKeys) } : {}),
        email: normalizeEmail(data.email),
        platform: getClientPlatform(),
      },
      authRequestConfig
    );

    if (response.data.success && response.data.data) {
      const { token, refreshToken } = response.data.data;
      await setAuthSession(token, refreshToken, response.data.data.user.id);
      return response.data.data;
    }

    throw new Error('Registration failed');
  } catch (error: unknown) {
    // Map error codes to Spanish messages
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al registrarse. Intenta de nuevo';

      switch (errorCode) {
        case 'PHONE_REQUIRED':
        case 'INVALID_PHONE':
          throw new RegistrationPhoneError(errorCode);
        case 'EMAIL_EXISTS':
          errorMessage = 'Este email ya está registrado';
          break;
        case 'INVALID_CREDENTIALS':
          errorMessage = 'Datos de registro inválidos';
          break;
        case 'LEGAL_ACCEPTANCE_REQUIRED':
          errorMessage = 'Debes aceptar las condiciones legales vigentes para crear la cuenta';
          break;
        case 'USER_TYPE_NOT_ALLOWED':
          errorMessage = 'El registro de clínicas no está disponible en este entorno';
          break;
        case 'INVALID_CLINIC_DATA':
          errorMessage = 'Introduce el nombre de la clínica para crear la cuenta';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al registrarse. Intenta de nuevo'));
  }
};

/**
 * Login a user
 */
export const login = async (data: LoginData): Promise<AuthResponse> => {
  try {
    const response = await api.post<{ success: boolean; data: AuthResponse }>(
      '/auth/login',
      {
        ...data,
        email: normalizeEmail(data.email),
        platform: getClientPlatform(),
      },
      authRequestConfig
    );

    if (response.data.success && response.data.data) {
      const { token, refreshToken } = response.data.data;
      await setAuthSession(token, refreshToken, response.data.data.user.id);
      return response.data.data;
    }

    throw new Error('Login failed');
  } catch (error: unknown) {
    // Map error codes to Spanish messages
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al iniciar sesión. Intenta de nuevo';

      switch (errorCode) {
        case 'INVALID_CREDENTIALS':
          errorMessage = 'Email o contraseña incorrectos';
          break;
        case 'EMAIL_EXISTS':
          errorMessage = 'Este email ya está registrado';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al iniciar sesión. Intenta de nuevo'));
  }
};

/**
 * Get current authenticated user
 */
export const getCurrentUser = async (): Promise<AuthResponse['user']> => {
  try {
    const response = await api.get<{ success: boolean; data: AuthUserPayload }>('/auth/me');

    if (response.data.success && response.data.data) {
      return {
        id: response.data.data.id,
        email: response.data.data.email,
        name: response.data.data.name,
        userType: response.data.data.userType,
        phone: response.data.data.phone,
        birthDate: response.data.data.birthDate,
        gender: response.data.data.gender,
        occupation: response.data.data.occupation,
        avatar: response.data.data.avatar,
        emailVerified: response.data.data.emailVerified,
        isAdmin: response.data.data.isAdmin,
        specialist: response.data.data.specialist
          ? {
              verificationStatus: response.data.data.specialist.verificationStatus,
              verificationSubmittedAt: response.data.data.specialist.verificationSubmittedAt,
            }
          : undefined,
      };
    }

    throw new Error('Failed to get user data');
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'Error al obtener datos del usuario'));
  }
};

/**
 * Logout user
 */
export const logout = async (): Promise<void> => {
  try {
    await logoutServerSession();
    await clearPersistedClinicalAccessSession();
    invalidateSpecialistsCache();
  } catch (_error: unknown) {
    await clearPersistedClinicalAccessSession();
    // Silently fail on logout errors - user should still be logged out locally
  }
};

/**
 * Login or register a user with Google identity.
 */
export const authenticateWithGoogle = async (data: GoogleAuthData): Promise<AuthResponse> => {
  try {
    const response = await api.post<{ success: boolean; data: AuthResponse }>(
      '/auth/google',
      {
        ...data,
        ...(data.acceptedLegalDocumentKeys ? { acceptedLegalDocuments: data.acceptedLegalDocuments ?? legalProofs(data.acceptedLegalDocumentKeys) } : {}),
        platform: getClientPlatform(),
      },
      authRequestConfig
    );

    if (response.data.success && response.data.data) {
      const { token, refreshToken } = response.data.data;
      await setAuthSession(token, refreshToken, response.data.data.user.id);
      return response.data.data;
    }

    throw new Error('Google authentication failed');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'No se pudo iniciar sesión con Google';

      switch (errorCode) {
        case 'REGISTRATION_REQUIRED':
          errorMessage = 'Completa el registro para continuar con Google';
          break;
        case 'PHONE_REQUIRED':
        case 'INVALID_PHONE':
          throw new RegistrationPhoneError(errorCode);
        case 'USER_TYPE_MISMATCH':
          errorMessage = getGoogleUserTypeMismatchMessage(data.expectedUserType);
          break;
        case 'INVALID_CLINIC_DATA':
          errorMessage = 'Introduce el nombre de la clínica para crear la cuenta';
          break;
        case 'GOOGLE_ACCOUNT_CONFLICT':
          errorMessage = 'Este correo ya está vinculado a otra cuenta de Google';
          break;
        case 'GOOGLE_AUTH_FAILED':
          errorMessage = 'No se pudo verificar tu cuenta de Google';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'No se pudo iniciar sesión con Google'));
  }
};

/**
 * Update user profile
 */
export const updateProfile = async (data: {
  name?: string;
  phone?: string;
  birthDate?: string;
  gender?: string;
  occupation?: string;
}): Promise<AuthResponse['user']> => {
  try {
    const response = await api.put<{ success: boolean; data: AuthUserPayload }>('/auth/profile', data);

    if (response.data.success && response.data.data) {
      return {
        id: response.data.data.id,
        email: response.data.data.email,
        name: response.data.data.name,
        userType: response.data.data.userType,
        phone: response.data.data.phone,
        birthDate: response.data.data.birthDate,
        gender: response.data.data.gender,
        occupation: response.data.data.occupation,
        avatar: response.data.data.avatar,
        emailVerified: response.data.data.emailVerified,
      };
    }

    throw new Error('Failed to update profile');
  } catch (error: unknown) {
    throw new Error(getErrorMessage(error, 'Error al actualizar perfil'));
  }
};

// ============================================================================
// EMAIL VERIFICATION
// ============================================================================

/**
 * Send verification email to user
 */
export const sendVerificationEmail = async (email: string): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await api.post<{ success: boolean; message: string }>(
      '/auth/verify-email/send',
      { email: normalizeEmail(email) }
    );

    if (response.data.success) {
      return {
        success: true,
        message: response.data.message || 'Correo de verificación enviado',
      };
    }

    throw new Error('Error al enviar correo de verificación');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al enviar correo de verificación';

      switch (errorCode) {
        case 'EMAIL_NOT_FOUND':
          errorMessage = 'No existe una cuenta con este correo electrónico';
          break;
        case 'ALREADY_VERIFIED':
          errorMessage = 'Este correo ya ha sido verificado';
          break;
        case 'RATE_LIMIT':
          errorMessage = 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al enviar correo de verificación'));
  }
};

/**
 * Verify email with token
 */
export const verifyEmail = async (
  token: string
): Promise<{ success: boolean; message: string; userType: BackendUserType }> => {
  try {
    const response = await api.get<{
      success: boolean;
      message: string;
      userType: BackendUserType;
    }>(
      `/auth/verify-email/${token}`
    );

    if (response.data.success) {
      return {
        success: true,
        message: response.data.message || 'Correo verificado correctamente',
        userType: response.data.userType,
      };
    }

    throw new Error('Error al verificar correo');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al verificar correo';

      switch (errorCode) {
        case 'TOKEN_INVALID':
          errorMessage = 'El enlace de verificación no es válido';
          break;
        case 'TOKEN_EXPIRED':
          errorMessage = 'El enlace de verificación ha expirado. Solicita uno nuevo';
          break;
        case 'TOKEN_ALREADY_USED':
          errorMessage = 'Este enlace ya ha sido utilizado';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al verificar correo'));
  }
};

/**
 * Resend verification email
 */
export const resendVerificationEmail = async (email: string): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await api.post<{ success: boolean; message: string }>(
      '/auth/verify-email/resend',
      { email: normalizeEmail(email) }
    );

    if (response.data.success) {
      return {
        success: true,
        message: response.data.message || 'Correo de verificación reenviado',
      };
    }

    throw new Error('Error al reenviar correo de verificación');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al reenviar correo de verificación';

      switch (errorCode) {
        case 'EMAIL_NOT_FOUND':
          errorMessage = 'No existe una cuenta con este correo electrónico';
          break;
        case 'ALREADY_VERIFIED':
          errorMessage = 'Este correo ya ha sido verificado';
          break;
        case 'RATE_LIMIT':
          errorMessage = 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al reenviar correo de verificación'));
  }
};

export interface UpdateUnverifiedEmailResult {
  email: string;
  verificationEmailSent: boolean;
}

export const updateUnverifiedProfessionalEmail = async (
  email: string
): Promise<UpdateUnverifiedEmailResult> => {
  try {
    const response = await api.patch<{
      success: boolean;
      data: UpdateUnverifiedEmailResult;
      message?: string;
    }>('/auth/me/email', { email: normalizeEmail(email) });

    if (response.data.success && response.data.data) {
      return response.data.data;
    }

    throw new Error('No se pudo actualizar el correo');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      if (errorCode === 'EMAIL_EXISTS') {
        throw new Error('Este email ya está registrado');
      }
      if (errorCode === 'ALREADY_VERIFIED') {
        throw new Error('El correo ya está verificado');
      }
    }

    throw new Error(getErrorMessage(error, 'No se pudo actualizar el correo'));
  }
};

// ============================================================================
// AVATAR UPLOAD
// ============================================================================

/**
 * Upload user avatar
 */
export const uploadAvatar = async (image: UploadAsset): Promise<AuthResponse['user']> => {
  try {
    const formData = await buildImageFormData('image', image, {}, 'avatar');
    const response = await api.post<{ success: boolean; data: AuthResponse['user']; message?: string }>(
      '/auth/upload-avatar',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );

    if (response.data.success && response.data.data) {
      return {
        id: response.data.data.id,
        email: response.data.data.email,
        name: response.data.data.name,
        userType: response.data.data.userType,
        phone: response.data.data.phone,
        birthDate: response.data.data.birthDate,
        gender: response.data.data.gender,
        occupation: response.data.data.occupation,
        avatar: response.data.data.avatar,
        emailVerified: response.data.data.emailVerified,
      };
    }

    throw new Error('Error al subir la foto de perfil');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al subir la foto de perfil';

      switch (errorCode) {
        case 'UPLOAD_FAILED':
          errorMessage = error.response.data?.message || 'Error al procesar la imagen';
          break;
        case 'UNAUTHORIZED':
          errorMessage = 'Debes iniciar sesión para subir una foto';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al subir la foto de perfil'));
  }
};

// ============================================================================
// PASSWORD RECOVERY
// ============================================================================

/**
 * Request password reset email
 */
export const requestPasswordReset = async (email: string): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await api.post<{ success: boolean; message: string }>(
      '/auth/password-reset/request',
      { email: normalizeEmail(email) }
    );

    if (response.data.success) {
      return {
        success: true,
        message: response.data.message || 'Correo de recuperación enviado',
      };
    }

    throw new Error('Error al solicitar recuperación de contraseña');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al solicitar recuperación de contraseña';

      switch (errorCode) {
        case 'EMAIL_NOT_FOUND':
          errorMessage = 'No existe una cuenta con este correo electrónico';
          break;
        case 'RATE_LIMIT':
          errorMessage = 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo';
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al solicitar recuperación de contraseña'));
  }
};

/**
 * Validate password reset token
 */
export const validateResetToken = async (token: string): Promise<{ valid: boolean; email?: string }> => {
  try {
    const response = await api.get<{ success: boolean; valid: boolean; email?: string }>(
      `/auth/password-reset/validate-token/${token}`
    );

    if (response.data.success) {
      return {
        valid: response.data.valid,
        email: response.data.email,
      };
    }

    return { valid: false };
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;

      switch (errorCode) {
        case 'TOKEN_INVALID':
        case 'TOKEN_EXPIRED':
        case 'TOKEN_ALREADY_USED':
          return { valid: false };
      }
    }

    throw new Error(getErrorMessage(error, 'Error al validar enlace de recuperación'));
  }
};

/**
 * Reset password with token
 */
export const resetPassword = async (
  token: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> => {
  try {
    const response = await api.post<{ success: boolean; message: string }>(
      '/auth/password-reset/verify',
      { token, newPassword }
    );

    if (response.data.success) {
      return {
        success: true,
        message: response.data.message || 'Contraseña actualizada correctamente',
      };
    }

    throw new Error('Error al restablecer contraseña');
  } catch (error: unknown) {
    if (hasResponseData(error)) {
      const errorCode = error.response.data?.code as string | undefined;
      let errorMessage = 'Error al restablecer contraseña';

      switch (errorCode) {
        case 'TOKEN_INVALID':
          errorMessage = 'El enlace de recuperación no es válido';
          break;
        case 'TOKEN_EXPIRED':
          errorMessage = 'El enlace de recuperación ha expirado. Solicita uno nuevo';
          break;
        case 'TOKEN_ALREADY_USED':
          errorMessage = 'Este enlace ya ha sido utilizado';
          break;
        case 'WEAK_PASSWORD':
          errorMessage = PASSWORD_REQUIREMENTS_MESSAGE;
          break;
        default:
          errorMessage = getErrorMessage(error, errorMessage);
      }

      throw new Error(errorMessage);
    }

    throw new Error(getErrorMessage(error, 'Error al restablecer contraseña'));
  }
};
