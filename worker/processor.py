from datetime import datetime, timezone
from operations import OPERATIONS
from logger import log


def process_task(job: dict) -> str:
    """
    Process a task job by executing the specified operation on the input text.

    Args:
        job: Dict with keys: taskId, operation, inputText

    Returns:
        The result string from the operation.

    Raises:
        ValueError: If the operation is not supported.
        Exception: Any error during processing.
    """
    task_id = job.get("taskId", "unknown")
    operation = job.get("operation", "")
    input_text = job.get("inputText", "")

    log.info(f"Processing task {task_id}: operation={operation}, input_length={len(input_text)}")

    if operation not in OPERATIONS:
        raise ValueError(f"Unsupported operation: {operation}")

    op_func = OPERATIONS[operation]
    result = op_func(input_text)

    log.info(f"Task {task_id} processed successfully: result_length={len(result)}")

    return result
