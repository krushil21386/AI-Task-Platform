import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';

const operationLabels = {
  uppercase: 'Uppercase',
  lowercase: 'Lowercase',
  reverse: 'Reverse',
  word_count: 'Word Count',
};

const TaskCard = ({ task }) => {
  const formattedDate = new Date(task.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <Link to={`/tasks/${task._id}`} className="block group">
      <div className="glass-card p-5 transition-all duration-300 hover:border-primary-400/40 hover:shadow-lg hover:shadow-primary-500/10 hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="text-base font-semibold text-surface-50 group-hover:text-primary-300 transition-colors truncate">
            {task.title}
          </h3>
          <StatusBadge status={task.status} />
        </div>

        <p className="text-sm text-surface-300 mb-3 line-clamp-2">
          {task.inputText}
        </p>

        <div className="flex items-center justify-between text-xs text-surface-300">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary-500/10 text-primary-300 font-medium">
            {operationLabels[task.operation] || task.operation}
          </span>
          <span>{formattedDate}</span>
        </div>

        {task.result && (
          <div className="mt-3 pt-3 border-t border-surface-700/50">
            <p className="text-xs text-surface-300 truncate">
              <span className="text-emerald-400 font-medium">Result:</span>{' '}
              {task.result}
            </p>
          </div>
        )}
      </div>
    </Link>
  );
};

export default TaskCard;
