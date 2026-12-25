import { Toaster as SonnerToaster } from 'sonner';
import { useAuth } from '../context/AuthContext';

export default function Toaster() {
  const { theme } = useAuth();
  return (
    <SonnerToaster
      position="top-center"
      offset={84}
      mobileOffset={76}
      theme={theme}
      richColors
      closeButton
      dir="rtl"
      toastOptions={{
        style: {
          fontFamily: 'IBM Plex Sans Arabic, Segoe UI, Tahoma, sans-serif',
          borderRadius: '12px',
        },
      }}
    />
  );
}
