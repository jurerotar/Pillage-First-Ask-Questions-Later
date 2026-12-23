import { Outlet, Scripts } from 'react-router';
import { ThemedDocument } from 'app/components/themed-document';
import { useAppUpdate } from 'app/hooks/use-app-update';
import { initFaro } from 'app/instrumentation/faro';
import { StateProvider } from 'app/providers/state-provider';
import './localization/i18n';
import './styles/app.css';

await initFaro();

export const HydrateFallback = () => (
  <ThemedDocument
    lang="en"
    head={
      <>
        <meta
          name="viewport"
          content="width=device-width,initial-scale=1,viewport-fit=cover"
        />
        <title>Loading...</title>
      </>
    }
  >
    <Scripts />
  </ThemedDocument>
);

const AppContent = () => {
  useAppUpdate();

  return <Outlet />;
};

const App = () => {
  return (
    <StateProvider>
      <AppContent />
    </StateProvider>
  );
};

export default App;
