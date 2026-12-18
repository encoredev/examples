from django.test import Client

NOTES = "/{{name}}/notes"


def test_edit_a_note_without_changing_its_title():
    client = Client()
    created = client.post(NOTES, {"title": "Shopping"}, content_type="application/json")
    assert created.status_code == 201
    url = f"{NOTES}/{created.json()['id']}"

    updated = client.patch(url, {"body": "Tea"}, content_type="application/json")
    assert updated.status_code == 200
    note = client.get(url).json()
    assert note["title"] == "Shopping"
    assert note["body"] == "Tea"


def test_invalid_title_leaves_the_notebook_empty():
    client = Client()
    response = client.post(NOTES, {"title": ""}, content_type="application/json")
    assert response.status_code == 400
    assert client.get(NOTES).json() == {"notes": []}
