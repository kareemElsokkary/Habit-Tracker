import { useNavigate } from 'react-router-dom';
import { ProgressOverview } from '../components/ProgressOverview.jsx';

export function DashboardPage() {
  const navigate = useNavigate();
  return (
    <section className="stack">
      <h1>Progress</h1>
      <ProgressOverview onSelectDate={(date) => navigate(`/?date=${date}`)} />
    </section>
  );
}
