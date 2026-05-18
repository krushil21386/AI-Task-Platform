import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/axios';
import StatusBadge from '../components/StatusBadge';
import toast from 'react-hot-toast';

const operationLabels = {
  uppercase: 'Uppercase',
  lowercase: 'Lowercase',
  reverse: 'Reverse',
  word_count: 'Word Count',
};

const TaskDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [runLoading, setRunLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['task', id],
    queryFn: async () => {
      const response = await api.get(`/api/tasks/${id}`);
      return response.data.task;
    },
    refetchInterval: 5000,
  });

  const task = data;

  const handleRun = async () => {
    setRunLoading(true);
    try {
      await api.post(`/api/tasks/${id}/run`);
      toast.success('Task queued for execution!');
      queryClient.invalidateQueries({ queryKey: ['task', id] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to run task';
      toast.error(message);
    } finally {
      setRunLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;

    setDeleteLoading(true);
    try {
      await api.delete(`/api/tasks/${id}`);
      toast.success('Task deleted');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      navigate('/dashboard');
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to delete task';
      toast.error(message);
    } finally {
      setDeleteLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
        <div className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }}></div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="glass-card p-8 text-center">
          <p className="text-red-400 text-sm mb-4">
            {error?.response?.data?.error || 'Task not found'}
          </p>
          <Link to="/dashboard" className="btn-primary text-sm">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const isActionable = task.status !== 'running';
  const formattedDate = new Date(task.createdAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-2 text-sm text-surface-300 mb-6">
        <Link to="/dashboard" className="hover:text-primary-300 transition-colors">Dashboard</Link>
        <span>/</span>
        <span className="text-surface-100">Task Details</span>
      </div>

      <div className="glass-card p-8 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
          <div className="flex-1">
            <h1 className="text-xl font-bold text-surface-50 mb-2">{task.title}</h1>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={task.status} />
              <span className="text-xs text-surface-300 px-2.5 py-1 rounded-lg bg-primary-500/10 text-primary-300 font-medium">
                {operationLabels[task.operation] || task.operation}
              </span>
              <span className="text-xs text-surface-300">{formattedDate}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleRun}
              disabled={!isActionable || runLoading}
              className="btn-primary flex items-center gap-2 text-sm"
              title={!isActionable ? 'Task is currently running' : 'Run this task'}
            >
              {runLoading ? (
                <div className="spinner"></div>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              )}
              {runLoading ? 'Queuing...' : 'Run Task'}
            </button>
            <button
              onClick={handleDelete}
              disabled={deleteLoading}
              className="btn-danger flex items-center gap-2"
            >
              {deleteLoading ? <div className="spinner"></div> : null}
              Delete
            </button>
          </div>
        </div>

        {/* Input Text */}
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-surface-200 mb-2">Input Text</h2>
          <div className="p-4 rounded-xl bg-surface-900/60 border border-surface-700/50">
            <pre className="text-sm text-surface-300 whitespace-pre-wrap font-sans break-words">{task.inputText}</pre>
          </div>
        </div>

        {/* Result */}
        {task.result !== null && task.result !== undefined && (
          <div className="mb-6 animate-slide-up">
            <h2 className="text-sm font-semibold text-surface-200 mb-2">Result</h2>
            <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
              <pre className="text-sm text-emerald-300 whitespace-pre-wrap font-sans break-words">{task.result}</pre>
            </div>
          </div>
        )}

        {/* Logs */}
        {task.logs && task.logs.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-surface-200 mb-2">Execution Logs</h2>
            <div className="p-4 rounded-xl bg-surface-900/60 border border-surface-700/50 space-y-1.5">
              {task.logs.map((log, index) => (
                <div key={index} className="flex items-start gap-2 text-xs">
                  <span className="text-primary-400 font-mono mt-0.5 shrink-0">{'>'}</span>
                  <span className="text-surface-300 font-mono">{log}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskDetail;
