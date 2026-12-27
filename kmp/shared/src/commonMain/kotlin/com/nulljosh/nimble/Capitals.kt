package com.nulljosh.nimble

/**
 * World capitals with no network, asked after the offline pack. A port of `capitalAnswer()` in docs/engine.js.
 * The table is the same text there; test/offline-pack.test.js fails when the two differ.
 */
internal object Capitals {
    private val table = """
        afghanistan=Kabul; albania=Tirana; algeria=Algiers; andorra=Andorra la Vella; angola=Luanda; antigua and barbuda=St. John's
        argentina=Buenos Aires; armenia=Yerevan; australia=Canberra; austria=Vienna; azerbaijan=Baku; bahamas=Nassau; bahrain=Manama
        bangladesh=Dhaka; barbados=Bridgetown; belarus=Minsk; belgium=Brussels; belize=Belmopan; benin=Porto-Novo, with the government in Cotonou
        bhutan=Thimphu; bolivia=Sucre, with the government in La Paz; bosnia and herzegovina=Sarajevo; bosnia=Sarajevo; botswana=Gaborone
        brazil=Brasília; brunei=Bandar Seri Begawan; bulgaria=Sofia; burkina faso=Ouagadougou; burundi=Gitega; cambodia=Phnom Penh
        cameroon=Yaoundé; cape verde=Praia; central african republic=Bangui; chad=N'Djamena; chile=Santiago; china=Beijing; colombia=Bogotá
        comoros=Moroni; costa rica=San José; croatia=Zagreb; cuba=Havana; cyprus=Nicosia; czechia=Prague; czech republic=Prague
        democratic republic of the congo=Kinshasa; dr congo=Kinshasa; drc=Kinshasa; republic of the congo=Brazzaville; denmark=Copenhagen
        djibouti=Djibouti City; dominica=Roseau; dominican republic=Santo Domingo; east timor=Dili; timor-leste=Dili; ecuador=Quito
        egypt=Cairo; el salvador=San Salvador; england=London; eritrea=Asmara; estonia=Tallinn; eswatini=Mbabane, with parliament in Lobamba
        ethiopia=Addis Ababa; fiji=Suva; finland=Helsinki; france=Paris; gabon=Libreville; gambia=Banjul
        georgia=Tbilisi for the country, Atlanta for the US state; germany=Berlin; ghana=Accra; greece=Athens; greenland=Nuuk
        grenada=St. George's; guatemala=Guatemala City; guinea=Conakry; guinea-bissau=Bissau; guyana=Georgetown; haiti=Port-au-Prince
        honduras=Tegucigalpa; hungary=Budapest; iceland=Reykjavik; india=New Delhi; indonesia=Jakarta, with a new capital, Nusantara, being built
        iran=Tehran; iraq=Baghdad; ireland=Dublin; israel=Jerusalem is its declared capital, though most countries keep their embassies in Tel Aviv
        italy=Rome; ivory coast=Yamoussoukro, with the government in Abidjan; jamaica=Kingston; japan=Tokyo; jordan=Amman; kazakhstan=Astana
        kenya=Nairobi; kiribati=South Tarawa; kosovo=Pristina; kuwait=Kuwait City; kyrgyzstan=Bishkek; laos=Vientiane; latvia=Riga
        lebanon=Beirut; lesotho=Maseru; liberia=Monrovia; libya=Tripoli; liechtenstein=Vaduz; lithuania=Vilnius; luxembourg=Luxembourg City
        madagascar=Antananarivo; malawi=Lilongwe; malaysia=Kuala Lumpur, with the government in Putrajaya; maldives=Malé; mali=Bamako
        malta=Valletta; marshall islands=Majuro; mauritania=Nouakchott; mauritius=Port Louis; mexico=Mexico City; micronesia=Palikir
        moldova=Chișinău; monaco=Monaco is a city-state, so it is its own capital; mongolia=Ulaanbaatar; montenegro=Podgorica; morocco=Rabat
        mozambique=Maputo; myanmar=Naypyidaw; burma=Naypyidaw; namibia=Windhoek; nauru=Nauru has no official capital. Its government is in Yaren
        nepal=Kathmandu; netherlands=Amsterdam, with the government in The Hague; new zealand=Wellington; nicaragua=Managua; niger=Niamey
        nigeria=Abuja; north korea=Pyongyang; north macedonia=Skopje; northern ireland=Belfast; norway=Oslo; oman=Muscat; pakistan=Islamabad
        palau=Ngerulmud; palestine=East Jerusalem is its declared capital, with the government in Ramallah; panama=Panama City
        papua new guinea=Port Moresby; paraguay=Asunción; peru=Lima; philippines=Manila; poland=Warsaw; portugal=Lisbon; puerto rico=San Juan
        qatar=Doha; romania=Bucharest; russia=Moscow; rwanda=Kigali; saint kitts and nevis=Basseterre; st kitts and nevis=Basseterre
        saint lucia=Castries; st lucia=Castries; saint vincent and the grenadines=Kingstown; st vincent and the grenadines=Kingstown
        samoa=Apia; san marino=San Marino; sao tome and principe=São Tomé; saudi arabia=Riyadh; scotland=Edinburgh; senegal=Dakar
        serbia=Belgrade; seychelles=Victoria; sierra leone=Freetown; singapore=Singapore is a city-state, so it is its own capital
        slovakia=Bratislava; slovenia=Ljubljana; solomon islands=Honiara; somalia=Mogadishu
        south africa=South Africa has three: Pretoria (government), Cape Town (parliament) and Bloemfontein (courts); south korea=Seoul
        south sudan=Juba; spain=Madrid; sri lanka=Sri Jayawardenepura Kotte, next to Colombo, the largest city; sudan=Khartoum
        suriname=Paramaribo; sweden=Stockholm; switzerland=Bern; syria=Damascus; taiwan=Taipei; tajikistan=Dushanbe; tanzania=Dodoma
        thailand=Bangkok; togo=Lomé; tonga=Nuku'alofa; trinidad and tobago=Port of Spain; tunisia=Tunis; turkey=Ankara; turkiye=Ankara
        turkmenistan=Ashgabat; tuvalu=Funafuti; uganda=Kampala; ukraine=Kyiv; united arab emirates=Abu Dhabi; uae=Abu Dhabi
        united kingdom=London; uk=London; u.k=London; great britain=London; britain=London; united states=Washington, D.C
        united states of america=Washington, D.C; usa=Washington, D.C; us=Washington, D.C; u.s=Washington, D.C; u.s.a=Washington, D.C
        america=Washington, D.C; uruguay=Montevideo; uzbekistan=Tashkent; vanuatu=Port Vila; vatican city=Vatican City; venezuela=Caracas
        vietnam=Hanoi; wales=Cardiff; yemen=Sanaa, with the recognized government in Aden; zambia=Lusaka; zimbabwe=Harare
    """.split(';', '\n').map { it.trim() }.filter { it.isNotEmpty() }.associate { it.substringBefore("=") to it.substringAfter("=") }

    private val ask = Regex("""^(?:what(?:'s|s| is) )?(?:the )?(?:capital(?: city)? of (?:the )?(.+)|(.+)'s capital(?: city)?)$""")

    fun answer(query: String): Answer.Text? {
        val q = query.trim().lowercase().replace(Regex("""\s+"""), " ").replace("’", "'").replace(Regex("""[\s?.!]+$"""), "")
        val m = ask.find(q) ?: return null
        val capital = table[m.groupValues[1].ifEmpty { m.groupValues[2] }] ?: return null
        return Answer.Text(heading = null, body = "$capital.", source = "Nimble")
    }
}
