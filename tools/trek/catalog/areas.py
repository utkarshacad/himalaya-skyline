"""The 21 areas treks are grouped by (the same names as on the painted map)."""

AREAS = {
    'Pakistan': ['Hindu Kush', 'Karakoram', 'Nanga Parbat'],
    'India': ['Kashmir', 'Ladakh', 'Dhauladhar', 'Kullu', 'Spiti', 'Gangotri', 'Nanda Devi', 'Kumaon', 'Sikkim', 'Arunachal'],
    'Nepal': ['West Nepal', 'Annapurna', 'Langtang', 'Everest', 'Makalu', 'Kangchenjunga'],
    'Bhutan': ['Bhutan'],
    'China (Tibet)': ['Tibet'],
}


def area_of(trek, middle):
    """Area of a trek from its country, its region text and the middle of its line (longitude, latitude)."""
    if trek.get('area'):
        return trek['area']
    lon, lat = middle
    country, region = trek['country'], trek['region']
    if country == 'China (Tibet)':
        return 'Tibet'
    if country == 'Bhutan':
        return 'Bhutan'
    if country == 'Pakistan':
        return 'Hindu Kush' if lon < 73.6 else 'Karakoram' if lat > 35.55 else 'Nanga Parbat'
    if country == 'Nepal':
        for east, name in ((83.3, 'West Nepal'), (84.75, 'Annapurna'), (86.1, 'Langtang'), (87.0, 'Everest'), (87.55, 'Makalu')):
            if lon < east:
                return name
        return 'Kangchenjunga'
    if lon > 90:
        return 'Arunachal'
    if lon > 87:
        return 'Sikkim'
    if 'Uttarakhand' in region:
        return 'Gangotri' if lon < 79.12 else 'Nanda Devi' if lon < 79.95 else 'Kumaon'
    if 'J&K' in region:
        return 'Kashmir'
    if 'Himachal' in region or ('Spiti' in region and 'Ladakh' not in region):
        return 'Dhauladhar' if lon < 76.95 else 'Kullu' if lon < 77.62 else 'Spiti'
    return 'Ladakh'
