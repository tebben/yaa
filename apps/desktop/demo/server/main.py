"""A server that only pretends."""

from dataclasses import dataclass


@dataclass
class User:
    name: str
    active: bool = True


def active_names(users: list[User]) -> list[str]:
    return [user.name for user in users if user.active]


if __name__ == "__main__":
    print(active_names([User("Ann"), User("Sam", active=False)]))
