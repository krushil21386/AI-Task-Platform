const Task = require('../models/Task');
const redisClient = require('../config/redis');
const logger = require('../utils/logger');

const getTasks = async (req, res, next) => {
  try {
    const tasks = await Task.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ tasks });
  } catch (error) {
    next(error);
  }
};

const getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findOne({
      _id: req.params.id,
      userId: req.user.id,
    }).lean();

    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    res.status(200).json({ task });
  } catch (error) {
    next(error);
  }
};

const createTask = async (req, res, next) => {
  try {
    const { title, inputText, operation } = req.body;

    if (!title || !inputText || !operation) {
      return res.status(400).json({ error: 'Title, inputText, and operation are required.' });
    }

    const validOperations = ['uppercase', 'lowercase', 'reverse', 'word_count'];
    if (!validOperations.includes(operation)) {
      return res.status(400).json({
        error: `Invalid operation. Must be one of: ${validOperations.join(', ')}`,
      });
    }

    const task = new Task({
      userId: req.user.id,
      title,
      inputText,
      operation,
      status: 'pending',
      logs: [`Task created at ${new Date().toISOString()}`],
    });

    await task.save();

    logger.info(`Task created: ${task._id} by user ${req.user.id}`);

    res.status(201).json({
      message: 'Task created successfully',
      task,
    });
  } catch (error) {
    next(error);
  }
};

const runTask = async (req, res, next) => {
  try {
    const task = await Task.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    if (task.status === 'running') {
      return res.status(400).json({ error: 'Task is already running.' });
    }

    // Reset task for execution
    const isFirstRun = task.result === null && task.logs.length <= 1;
    task.status = 'pending';
    task.result = null;
    if (isFirstRun) {
      task.logs.push(`Task queued for execution at ${new Date().toISOString()}`);
    } else {
      task.logs.push(`Task queued for re-run at ${new Date().toISOString()}`);
    }
    await task.save();

    const job = JSON.stringify({
      taskId: task._id.toString(),
      operation: task.operation,
      inputText: task.inputText,
    });

    try {
      await redisClient.lpush('task_queue', job);
      logger.info(`Task ${task._id} pushed to queue`);
    } catch (redisError) {
      logger.error(`Redis LPUSH failed for task ${task._id}: ${redisError.message}`);
      task.status = 'failed';
      task.logs.push(`Failed to queue task: Redis unavailable at ${new Date().toISOString()}`);
      await task.save();
      return res.status(503).json({ error: 'Task queue service unavailable. Please try again later.' });
    }

    res.status(200).json({
      message: 'Task queued for execution',
      taskId: task._id,
    });
  } catch (error) {
    next(error);
  }
};

const deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    logger.info(`Task deleted: ${req.params.id} by user ${req.user.id}`);

    res.status(200).json({ message: 'Task deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = { getTasks, getTaskById, createTask, runTask, deleteTask };
