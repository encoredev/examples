"""Set Django up for `encore test`, which runs the tests with pytest."""

import os

import django
import pytest

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()


@pytest.fixture(autouse=True)
def migrated_database():
    """Each test gets an empty database of its own: apply Django's migrations
    to it, as main.py does before serving."""
    from django.core.management import call_command

    call_command("migrate", interactive=False, verbosity=0)
