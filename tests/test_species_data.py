def test_totals_count_each_herd_once_and_keep_take_types_apart(client):
    data = client.get("/api/co/elk").json()
    assert data["years"]["2024"]["totals"] == {
        "herd_size": 45480,
        "take_types": {
            "archery": {"harvest": 158, "hunters": 591},
            "rifle": {"harvest": 500, "hunters": 900},
        },
    }


def test_hunts_list_their_units_and_count_once(client):
    year = client.get("/api/co/elk").json()["years"]["2025"]
    archery, rifle = year["hunts"]
    assert (archery["code"], archery["hunters"], archery["units"]) == ("EE012O1A", 548, [12, 23])
    assert rifle["units"] == []  # the brochure doesn't list any
    assert year["units"] == {}
    assert year["totals"]["take_types"]["archery"] == {"harvest": 137, "hunters": 548}


def test_herd_lists_its_units(client):
    herds = client.get("/api/co/elk").json()["years"]["2024"]["herds"]
    assert herds[0] == {
        "id": "6",
        "name": "White River",
        "estimate": 36480,
        "males_per_100_females": 25,
        "units": [11, 12],
    }


def test_success_is_the_printed_figure(client):
    # 7 of 15 is 47%, but the state prints 44%. The site must show what the state prints.
    units = client.get("/api/co/elk").json()["years"]["2024"]["units"]["archery"]
    assert units[0]["success_percent"] == 44


def test_year_without_herd_estimates_is_not_zero(client):
    totals = client.get("/api/co/elk").json()["years"]["2023"]["totals"]
    assert (totals["take_types"]["archery"]["harvest"], totals["herd_size"]) == (9, None)


def test_works_without_an_openai_key(client, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY")
    assert client.get("/api/CO/Elk").status_code == 200


def test_unknown_species_or_state(client):
    assert client.get("/api/co/unicorn").status_code == 404
    assert client.get("/api/zz/elk").status_code == 404
    assert client.get("/api/co/elk' OR '1'='1").status_code == 404
