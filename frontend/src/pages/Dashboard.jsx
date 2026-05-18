import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../api/axios';
import TaskCard from '../components/TaskCard';

const Dashboard = () => {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const response = await api.get('/api/tasks');
      return response.data.tasks;
    },
    refetchInterval: 5000, // Poll every 5 seconds
  });

  const tasks = data || [];

  const stats = {
    total: tasks.length,
    pending: tasks.filter((t) => t.status === 'pending').length,
    running: tasks.filter((t) => t.status === 'running').length,
    success: tasks.filter((t) => t.status === 'success').length,
    failed: tasks.filter((t) => t.status === 'failed').length,
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-surface-50">Dashboard</h1>
          <p className="text-sm text-surface-300 mt-1">Manage and monitor your tasks</p>
        </div>
        <Link to="/tasks/new" className="btn-primary inline-flex items-center gap-2 self-start">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Task
        </Link>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8">
        {[
          { label: 'Total', value: stats.total, color: 'from-primary-500 to-primary-700' },
          { label: 'Pending', value: stats.pending, color: 'from-yellow-500 to-amber-600' },
          { label: 'Running', value: stats.running, color: 'from-blue-500 to-blue-700' },
          { label: 'Success', value: stats.success, color: 'from-emerald-500 to-emerald-700' },
          { label: 'Failed', value: stats.failed, color: 'from-red-500 to-red-700' },
        ].map((stat) => (
          <div key={stat.label} className="glass-card p-4 text-center">
            <p className="text-2xl font-bold text-surface-50">{stat.value}</p>
            <p className="text-xs font-medium text-surface-300 mt-1">{stat.label}</p>
            <div className={`h-0.5 w-8 mx-auto mt-2 rounded-full bg-gradient-to-r ${stat.color}`}></div>
          </div>
        ))}
      </div>

      {/* Tasks List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }}></div>
        </div>
      ) : isError ? (
        <div className="glass-card p-8 text-center">
          <p className="text-red-400 text-sm">
            {error?.response?.data?.error || 'Failed to load tasks. Please try again.'}
          </p>
        </div>
      ) : tasks.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary-500/10 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-surface-100 mb-1">No tasks yet</h3>
          <p className="text-sm text-surface-300 mb-5">Create your first task to get started</p>
          <Link to="/tasks/new" className="btn-primary inline-flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create Task
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <TaskCard key={task._id} task={task} />
          ))}
        </div>
      )}
    </div>
  );
};

export default Dashboard;
