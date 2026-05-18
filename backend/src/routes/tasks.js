const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const {
  getTasks,
  getTaskById,
  createTask,
  runTask,
  deleteTask,
} = require('../controllers/taskController');

router.use(auth);

router.get('/', getTasks);
router.post('/', createTask);
router.get('/:id', getTaskById);
router.post('/:id/run', runTask);
router.delete('/:id', deleteTask);

module.exports = router;
