"""Editorial starter catalogue. All hours, fares and durations are indicative."""
CITIES = {
    "Jaipur": ["Rajasthan", "Palaces, craft and the old city", 26.9239, 75.8267],
    "Udaipur": ["Rajasthan", "Lakes, galleries and palace courtyards", 24.575, 73.681],
    "Kochi": ["Kerala", "Harbour walks, art and coastal kitchens", 9.965, 76.242],
}
# Name, category, latitude, longitude, earliest hour, closing hour, visit minutes,
# indicative per-person rupees, indoor, hidden gem, editorial note
ROWS = {
"Jaipur": [
("Hawa Mahal","Heritage",26.9239,75.8267,9,17,60,100,0,0,"The small windows of the Palace of Winds look onto the old city. Pause across the street to see the full facade."),
("City Palace","Heritage",26.9258,75.8237,10,17,90,300,1,0,"Successive Jaipur rulers added courtyards and galleries to this palace complex. Allow time for the carved gateways."),
("Jantar Mantar","History",26.9248,75.8246,9,17,60,100,0,0,"These monumental instruments use sunlight and shadows to measure time and observe the sky."),
("Amer Fort","Heritage",26.9855,75.8513,9,17,120,150,0,0,"Follow the courtyards up the hillside for views across Maota Lake. The approach adds walking time."),
("Jal Mahal waterfront","Nature",26.953,75.846,7,18,35,0,0,0,"The lakeside promenade frames the water palace against the Aravalli hills. The suggested visit is to the waterfront."),
("Anokhi Museum","Craft",26.991,75.850,10,17,60,100,1,1,"Block printing tools, textiles and demonstrations connect the gallery to Jaipur’s working craft traditions."),
("Albert Hall Museum","History",26.9117,75.8195,10,17,75,100,1,0,"The museum stands in Ram Niwas Garden. Its galleries make a useful indoor alternative."),
("Johari Bazaar","Shopping",26.9204,75.826,11,19,60,0,0,0,"Explore jewellers and small workshops along the arcaded streets. Leave room for unplanned stops."),
("Masala Chowk","Food",26.9098,75.818,10,20,60,250,0,0,"A food court brings several local kitchens together. Choose dishes after checking current prices."),
("Panna Meena ka Kund","History",26.992,75.851,9,17,35,0,0,1,"View the geometric stepwell from the permitted edge. Ask locally about visitor access."),
("Patrika Gate","Craft",26.8375,75.8009,8,18,45,0,0,1,"Painted arches draw on regional art and architecture. Allow time to reach the southern side of the city."),
("Central Park","Nature",26.9025,75.809,7,18,50,0,0,0,"A level garden walk offers a quieter break between city visits.")],
"Udaipur": [
("City Palace Udaipur","Heritage",24.5765,73.6835,10,17,100,350,1,0,"Courtyards and galleries overlook Lake Pichola."),
("Gangaur Ghat","Nature",24.5797,73.6808,7,18,40,0,0,0,"Follow the steps down to the lakeside promenade."),
("Bagore Ki Haveli","History",24.5796,73.6811,10,17,60,100,1,0,"Explore the old lakeside residence and its decorated rooms."),
("Shilpgram","Craft",24.6138,73.6584,11,18,85,100,0,1,"Look for craft workshops in this village-style cultural complex."),
("Bada Bazaar","Shopping",24.5825,73.685,11,18,55,0,0,0,"Walk the market lanes and leave time for small shops."),
("Old city food walk","Food",24.579,73.682,10,19,60,250,0,1,"Set aside an hour for small kitchens around the old city.")],
"Kochi": [
("Fort Kochi waterfront","Nature",9.9687,76.2411,7,18,55,0,0,0,"Watch the tide from the promenade near the fishing nets."),
("Mattancherry Palace","History",9.9583,76.2593,10,17,60,100,1,0,"The palace galleries introduce the history of the Kochi royal family."),
("Jew Town","Shopping",9.9568,76.2599,10,18,60,0,0,0,"Small stores and former warehouses line the lanes near the waterfront."),
("Kashi Art Café area","Food",9.9659,76.2412,9,18,60,300,1,0,"Stop for food and contemporary art around Burgher Street."),
("David Hall garden","Craft",9.9637,76.2386,10,17,50,100,1,1,"A heritage bungalow and garden offer a quieter art stop."),
("Vasco da Gama Square","Heritage",9.968,76.242,7,18,40,0,0,1,"The square connects Fort Kochi’s trading history with its present-day waterfront.")]
}
CITIES.update({
    "Panaji": ["Goa", "Colourful lanes and the Mandovi waterfront",15.498,73.828],
    "Mysuru": ["Karnataka", "Royal architecture and market mornings",12.307,76.655],
    "Delhi": ["Delhi", "Garden tombs, bazaars and layered history",28.593,77.223],
})
ROWS.update({
"Panaji": [
("Fontainhas","Heritage",15.495,73.832,8,18,60,0,0,0,"Walk the public lanes around the brightly painted houses. Respect residential doorways."),
("Mandovi promenade","Nature",15.501,73.826,7,19,45,0,0,0,"Look across the Mandovi from the riverfront walkway."),
("Goa State Museum area","History",15.501,73.83,10,17,50,0,1,1,"Explore the heritage district around the old Secretariat. Confirm gallery access locally."),
("Panaji Market","Shopping",15.499,73.823,9,18,50,0,0,0,"Fresh produce, spices and small shops fill the market."),
("Campal gardens","Nature",15.497,73.818,8,18,45,0,0,1,"Mature trees shade the paths by the river."),
("Latin Quarter kitchens","Food",15.496,73.832,11,19,60,350,1,0,"Allow an unhurried lunch in the Latin Quarter.")],
"Mysuru": [
("Mysore Palace","Heritage",12.305,76.655,10,17,90,120,1,0,"Walk through the royal reception halls and their painted ceilings."),
("Devaraja Market","Shopping",12.312,76.651,8,18,60,0,0,0,"Find flowers, fruit and incense in the market lanes."),
("Jaganmohan Palace","Craft",12.307,76.649,10,17,70,100,1,0,"Visit the palace art gallery and its collections."),
("Karanji Lake","Nature",12.303,76.673,9,17,70,50,0,0,"A lakeside walk gives the day a quiet break."),
("Rail Museum","History",12.317,76.644,10,17,60,80,0,1,"See historic carriages and locomotives near the station."),
("Old city tiffin stop","Food",12.309,76.651,9,18,50,180,1,1,"Take a break for dosa and filter coffee.")],
"Delhi": [
("Humayun’s Tomb","Heritage",28.593,77.251,8,17,90,100,0,0,"Follow the garden paths to the Mughal garden tomb."),
("Sunder Nursery","Nature",28.597,77.249,8,18,75,100,0,0,"Restored monuments and shaded paths share this large garden."),
("National Crafts Museum","Craft",28.614,77.243,10,17,75,100,1,0,"Browse regional craft traditions and courtyard exhibits."),
("Lodhi Garden","Nature",28.593,77.219,7,18,60,0,0,0,"Loop between the garden tombs and quiet lawns."),
("Lodhi Art District","Craft",28.581,77.221,9,17,50,0,0,1,"Find large murals along residential streets and keep entrances clear."),
("Khan Market kitchens","Food",28.6,77.227,11,19,60,400,1,0,"Plan a meal break among the market’s small restaurants.")],
})
PLACES = {}
for city, rows in ROWS.items():
    for i, row in enumerate(rows):
        name, tag, lat, lon, opens, closes, minutes, fee, indoor, gem, note = row
        key = f"{city.lower()}-{i+1}"
        PLACES[key] = dict(id=key, city=city, name=name, tag=tag, lat=lat, lon=lon,
            opens=opens*60, closes=closes*60, minutes=minutes, fee=fee,
            indoor=bool(indoor), gem=bool(gem), note=note)
