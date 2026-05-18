import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import toast from 'react-hot-toast';

const operations = [
  { value: 'uppercase', label: 'Uppercase', desc: 'Convert text to UPPERCASE' },
  { value: 'lowercase', label: 'Lowercase', desc: 'Convert text to lowercase' },
  { value: 'reverse', label: 'Reverse', desc: 'Reverse the text string' },
  { value: 'word_count', label: 'Word Count', desc: 'Count the number of words' },
];

const CreateTask = () => {
  const [title, setTitle] = useState('');
  const [inputText, setInputText] = useState('');
  const [operation, setOperation] = useState('uppercase');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim() || !inputText.trim()) {
      toast.error('Please fill in all fields');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/api/tasks', { title, inputText, operation });
      toast.success('Task created successfully!');
      navigate(`/tasks/${response.data.task._id}`);
    } catch (error) {
      const message = error.response?.data?.error || 'Failed to create task';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-surface-50">Create New Task</h1>
        <p className="text-sm text-surface-300 mt-1">Define your text transformation task</p>
      </div>

      <div className="glass-card p-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="task-title" className="block text-sm font-medium text-surface-200 mb-1.5">
              Task Title
            </label>
            <input
              id="task-title"
              type="text"
              className="input-field"
              placeholder="e.g., Convert blog post to uppercase"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
            />
          </div>

          <div>
            <label htmlFor="task-input" className="block text-sm font-medium text-surface-200 mb-1.5">
              Input Text
            </label>
            <textarea
              id="task-input"
              className="input-field min-h-[140px] resize-y"
              placeholder="Enter the text you want to transform..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              maxLength={10000}
              required
            />
            <p className="text-xs text-surface-300 mt-1 text-right">
              {inputText.length}/10,000
            </p>
          </div>

          <div>
            <label htmlFor="task-operation" className="block text-sm font-medium text-surface-200 mb-1.5">
              Operation
            </label>
            <div className="grid grid-cols-2 gap-3">
              {operations.map((op) => (
                <button
                  key={op.value}
                  type="button"
                  onClick={() => setOperation(op.value)}
                  className={`p-3 rounded-xl border text-left transition-all duration-200 ${
                    operation === op.value
                      ? 'border-primary-500 bg-primary-500/10 shadow-lg shadow-primary-500/10'
                      : 'border-surface-700/50 bg-surface-900/50 hover:border-surface-700'
                  }`}
                >
                  <p className={`text-sm font-semibold ${operation === op.value ? 'text-primary-300' : 'text-surface-200'}`}>
                    {op.label}
                  </p>
                  <p className="text-xs text-surface-300 mt-0.5">{op.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="flex-1 px-4 py-2.5 rounded-xl border border-surface-700 text-surface-300 font-medium text-sm hover:bg-surface-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary flex-1 flex items-center justify-center gap-2"
              disabled={loading}
            >
              {loading ? <div className="spinner"></div> : null}
              {loading ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateTask;
