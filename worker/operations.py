def uppercase(text: str) -> str:
    """Convert text to uppercase."""
    return text.upper()


def lowercase(text: str) -> str:
    """Convert text to lowercase."""
    return text.lower()


def reverse_string(text: str) -> str:
    """Reverse the input text."""
    return text[::-1]


def word_count(text: str) -> str:
    """Count the number of words in the text. Returns count as string."""
    count = len(text.split())
    return str(count)


OPERATIONS = {
    "uppercase": uppercase,
    "lowercase": lowercase,
    "reverse": reverse_string,
    "word_count": word_count,
}
