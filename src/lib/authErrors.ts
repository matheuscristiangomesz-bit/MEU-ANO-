export type AuthFriendlyError = {
  message: string;
  field?: 'email' | 'password' | 'general';
  suggestReset?: boolean;
  suggestSignup?: boolean;
  suggestLogin?: boolean;
  rateLimited?: boolean;
};

function getCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code: unknown }).code);
  }
  return '';
}

export function mapAuthError(
  err: unknown,
  context: 'login' | 'signup' | 'reset' | 'magic_link' | 'google' | 'apple' | 'general' = 'general'
): AuthFriendlyError {
  const code = getCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/too-many-requests') {
    return {
      message: 'Você tentou muitas vezes. Aguarde alguns minutos e tente de novo.',
      field: 'general',
      rateLimited: true,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      message: 'Sem conexão com o servidor. Verifique sua internet e tente novamente.',
      field: 'general',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      message: 'Entrada cancelada. Clique novamente quando quiser continuar.',
      field: 'general',
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      message: 'O navegador bloqueou a janela de login. Libere pop-ups para este site e tente de novo.',
      field: 'general',
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      message: `Domínio não autorizado no login (${host}). Adicione este endereço em Authentication > Settings > Authorized domains no Firebase.`,
      field: 'general',
    };
  }

  if (code === 'auth/web-storage-unsupported') {
    return {
      message: 'Seu navegador bloqueou o armazenamento necessário para entrar. Libere cookies para este site ou abra em uma nova aba.',
      field: 'general',
    };
  }

  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    if (context === 'apple') {
      return {
        message: 'O login com Apple ainda não está ativado neste projeto. Use Google ou e-mail por enquanto.',
        field: 'general',
      };
    }
    if (context === 'google') {
      return {
        message: 'O login com Google ainda não está ativado no projeto. Use e-mail ou ative o provedor no console.',
        field: 'general',
      };
    }
    if (context === 'magic_link') {
      return {
        message: 'A entrada por link mágico ainda não está ativada no Firebase (ative "E-mail/senha" e "Link de e-mail" em Sign-in method).',
        field: 'general',
      };
    }
    return {
      message: 'Esse método de acesso ainda não está ativado no Firebase. Use Google ou ative E-mail/senha no console.',
      field: 'general',
    };
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return {
      message: 'Esse e-mail já está conectado por outro método (por exemplo, Google). Entre pelo mesmo método usado antes.',
      field: 'email',
    };
  }

  if (context === 'login') {
    // Anti-enumeration: NEVER reveal whether email or password specifically is wrong.
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-login-credentials'
    ) {
      return {
        message: 'E-mail ou senha incorretos. Quer tentar de novo ou recuperar a senha?',
        field: 'general',
        suggestReset: true,
      };
    }
    if (code === 'auth/invalid-email') {
      return {
        message: 'Digite um endereço de e-mail válido.',
        field: 'email',
      };
    }
    if (code === 'auth/user-disabled') {
      return {
        message: 'Esta conta foi desativada. Entre em contato se precisar de ajuda.',
        field: 'general',
      };
    }
  }

  if (context === 'signup') {
    if (code === 'auth/email-already-in-use') {
      return {
        message: 'Já existe uma conta com esse e-mail. Quer entrar ou recuperar a senha?',
        field: 'email',
        suggestLogin: true,
        suggestReset: true,
      };
    }
    if (code === 'auth/weak-password') {
      return {
        message: 'Escolha uma senha mais forte, com pelo menos 8 caracteres.',
        field: 'password',
      };
    }
    if (code === 'auth/invalid-email') {
      return {
        message: 'Digite um endereço de e-mail válido.',
        field: 'email',
      };
    }
  }

  if (context === 'reset') {
    if (code === 'auth/invalid-email') {
      return {
        message: 'Digite um endereço de e-mail válido para receber o link.',
        field: 'email',
      };
    }
    if (code === 'auth/user-not-found') {
      return {
        message: 'Esse e-mail ainda não tem conta. Quer criar uma?',
        field: 'email',
        suggestSignup: true,
      };
    }
  }

  if (context === 'magic_link') {
    if (code === 'auth/invalid-email') {
      return {
        message: 'Digite um endereço de e-mail válido.',
        field: 'email',
      };
    }
    if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
      return {
        message: 'Esse link de acesso já foi usado ou expirou. Solicite um novo link.',
        field: 'general',
      };
    }
  }

  if (code === 'auth/requires-recent-login') {
    return {
      message: 'Por segurança, entre novamente na sua conta antes de concluir esta ação.',
      field: 'general',
    };
  }

  if (code === 'auth/invalid-email') {
    return {
      message: 'Digite um endereço de e-mail válido.',
      field: 'email',
    };
  }

  return {
    message: 'Não foi possível concluir agora. Tente novamente em instantes.',
    field: 'general',
  };
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barColor: string;
  missing: string[];
  meetsMinimum: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const missing: string[] = [];
  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNum = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (!hasMinLen) missing.push('Mínimo de 8 caracteres');
  if (!hasUpper) missing.push('1 letra maiúscula');
  if (!hasLower) missing.push('1 letra minúscula');
  if (!hasNum) missing.push('1 número');
  if (!hasSymbol) missing.push('1 símbolo (ex.: ! @ #)');

  let points = 0;
  if (hasMinLen) points += 1;
  if (hasUpper && hasLower) points += 1;
  if (hasNum) points += 1;
  if (hasSymbol || password.length >= 12) points += 1;

  if (!password) {
    return { score: 0, label: '', barColor: 'bg-[#1E293B]', missing, meetsMinimum: false };
  }
  if (points <= 1) {
    return { score: 1, label: 'Fraca', barColor: 'bg-[#EF4444]', missing, meetsMinimum: hasMinLen };
  }
  if (points === 2) {
    return { score: 2, label: 'Razoável', barColor: 'bg-[#F59E0B]', missing, meetsMinimum: hasMinLen };
  }
  if (points === 3) {
    return { score: 3, label: 'Boa', barColor: 'bg-[#38BDF8]', missing, meetsMinimum: hasMinLen };
  }
  return { score: 4, label: 'Forte', barColor: 'bg-[#16A34A]', missing, meetsMinimum: hasMinLen };
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isAppleDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  return /iPhone|iPad|iPod|Macintosh/i.test(ua) || /Mac|iPhone|iPad|iPod/i.test(platform);
}
