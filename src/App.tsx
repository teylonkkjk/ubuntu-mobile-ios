import { BootScreen } from './components/BootScreen';
import { DesktopShell } from './components/DesktopShell';
import { GrubScreen } from './components/GrubScreen';
import { LockScreen } from './components/LockScreen';
import { UbuntuProvider, useUbuntu } from './os/useUbuntuStore';

function UbuntuRoot() {
  const { stage } = useUbuntu();
  if (stage === 'grub') return <GrubScreen />;
  if (stage === 'booting') return <BootScreen />;
  if (stage === 'locked') return <LockScreen />;
  return <DesktopShell />;
}

export default function App() {
  return (
    <UbuntuProvider>
      <UbuntuRoot />
    </UbuntuProvider>
  );
}
