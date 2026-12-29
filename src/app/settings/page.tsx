import AdminShell from '@/components/admin-shell';
import SettingsForm from './settings-form';

export default function SettingsPage() {
  return (
    <AdminShell>
      <main>
        <h1>웹훅 설정</h1>
        <SettingsForm />
      </main>
    </AdminShell>
  );
}
