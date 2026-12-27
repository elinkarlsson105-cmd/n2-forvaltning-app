// Kontrollpunkterna kommer ur Overlatelsetillsyn_BRF.xlsx. Punkt 28 och 62 där är sammanslagna till en,
// så numren skiljer sig från 28 och framåt. Tredje värdet är texten bakom i-knappen.
// Fler besiktningstyper läggs till som en ny post i MALLAR.
const MALLAR = {
  avflyttning: {
    namn: "Överlåtelsetillsyn",
    protokoll: "Protokoll för bostadsrätt",
    avgransning: [
      "Överlåtelsetillsynen utförs på uppdrag av bostadsrättsföreningen. Den avser i första hand föreningens ansvarsområden samt synliga förhållanden som kan medföra skada på fastigheten eller risk för personer och egendom.",
      "Kontrollen är okulär och omfattar synliga och åtkomliga delar samt de kompletterande kontroller som framgår av protokollet. Protokollet redovisar de iakttagelser som gjorts vid tillsynstillfället.",
      "Tillsynen är inte en fullständig teknisk besiktning. Den omfattar inte dolda konstruktioner, installationers fullständiga funktion eller verifiering av att utförda arbeten uppfyller samtliga myndighets- och branschkrav. Vid behov av fördjupad teknisk bedömning rekommenderas separat specialistutredning. Tillsynen ersätter inte köparens egen undersökning av bostadsrätten.",
      "Eventuell fuktindikering redovisas vid den punkt den gäller och ersätter inte en fuktutredning. Angivet ansvar är preliminärt och bedöms enligt lag, stadgar och omständigheter. Protokollet avgör inte vem som ska betala.",
    ],
    // det som en överlåtelsetillsyn minst ska täcka
    minimum: [
      ["Köksfläkt och ventilationsdon", ["01", "02", "25", "37", "38"]],
      ["Vatten, avlopp och diskmaskin i kök", ["05", "06", "07", "08", "09", "10"]],
      ["Vatten, avlopp och golvbrunn i badrum", ["14", "15", "20", "21", "22", "23"]],
      ["Tecken på fukt i kök och badrum", ["04", "16", "17", "24"]],
      ["Radiatorer och termostater", ["42", "43", "44"]],
      ["Eluttag, kablar och elcentral", ["12", "27", "53", "54"]],
      ["Balkong eller uteplats", ["50", "51"]],
      ["Ombyggnader och tillstånd", ["58", "59", "60", "61"]],
    ],
    tillvalspunkter: { "62": "forrad", "63": "nycklar" }, // visas bara när tillvalet är beställt
    nivaer: [
      ["Nivå 1. Okulär överlåtelsetillsyn", "Standard och ingår alltid. Synliga installationer, synliga skador och läckagerisker, förändringar mot tillgänglig planritning, direkt relevanta tillstånd, dokumentation och foton samt rekommendation om fortsatt utredning. Att öppna ett fönster eller stänga en dörr hör hit."],
      ["Nivå 2. Kompletterande kontroller", "Beställs separat och väljs under Uppgifter: fuktindikering, enkel funktionskontroll (till exempel att spola i kranar och starta köksfläkten), fördjupad dokumentationskontroll, förråd, nycklar och efterkontroll. Kräver rätt kunskap och utrustning."],
      ["Nivå 3. Teknisk specialistutredning", "Görs av specialist på separat uppdrag: bärighet, fuktutredning, elbesiktning, ventilationsmätning, OVK och bedömning av tätskikt."],
    ],
    formuleringar: [
      ["Elinstallation godkänd", "Ingen synlig avvikelse noterad"],
      ["Badrum fuktsäkert", "Inga synliga tecken på fuktskada noterades"],
      ["Tätskikt godkänt", "Tätskiktets funktion har inte bedömts"],
      ["Ventilation godkänd", "Ventilationsdon okulärt kontrollerat"],
      ["Planlösning godkänd", "Ingen synlig avvikelse mot tillgänglig ritning"],
      ["Inga fel förekommer", "Inga anmärkningar inom kontrollens omfattning"],
    ],
    kvittens: "Säljaren får protokollet via mejl och bekräftar mottagandet genom att svara. Bekräftelsen gäller att protokollet är mottaget, inte att säljaren godkänner innehållet eller tar på sig ansvar.",
    fuktpunkter: ["04", "24", "28"], // kök, badrum och extra våtrum
    steg: [
      ["1. Förbered", "Bekräfta beställare, uppdrag, beställda tillval, tillträde, lägenhet och eventuella särskilda instruktioner. Läs föreningens stadgar, relevant OVK-protokoll, tidigare anmärkningar och tillgängliga ombyggnadstillstånd."],
      ["2. Kontrollera", "Berätta på plats vad uppdraget omfattar. Välj först under Uppgifter vilka rum som finns. Gör klart ett rum innan du går vidare till nästa, och titta på det som är åtkomligt. Ta det som gäller hela lägenheten sist."],
      ["3. Dokumentera", "Ange en status för varje punkt. Vid avvikelse skriver du exakt plats, vad du ser, förslag på åtgärd och tar foto. Skriv även varför en punkt inte kunde kontrolleras. Beskriv inte en misstanke som ett bekräftat fel."],
      ["4. Följ upp", "Vid allvarlig eller omedelbar risk: avbryt en osäker kontroll, underrätta styrelsen och kontakta rätt specialist enligt föreningens rutin. Ring 112 vid omedelbar fara. Vid övriga avvikelser: föreslå åtgärd och låt styrelsen bedöma ansvar och tidsfrist."],
      ["5. Avsluta", "Kontrollera sammanställningen, signera som teknisk förvaltare och markera tillsynen som klar. Mejla protokollet till säljaren och beställaren, notera när säljaren har bekräftat mottagandet och följ upp enligt styrelsens besked."],
    ],
    specialister: [
      ["Vatten och avlopp", "Dropp, rost, lösa rör, skadade slangar eller andra tecken på läckage bedöms av VVS-företag. Ett aktivt läckage är skyndsamt."],
      ["Våtrum och fukt", "Sprickor, släpp eller misstänkt otät anslutning vid golvbrunn bedöms av våtrumssakkunnig. Missfärgning, svällning och lukt bedöms av fuktsakkunnig. Bedöm inte tätskikt som inte syns."],
      ["Ventilation", "Blockerade eller ändrade don, extra fläktar och avvikande anslutningar bedöms av ventilationstekniker. Du mäter inga flöden och kontrollen ersätter inte OVK."],
      ["Värme", "Rost, läckage eller synliga ändringar bedöms av VVS-företag. Rör inte utrustning som verkar osäker."],
      ["El", "Titta bara utifrån. Lösa eller skadade delar och brända märken bedöms av registrerat elinstallationsföretag. Håll avstånd vid fara."],
      ["Fönster, dörrar och byggnad", "Skadade fönster bedöms av förvaltare eller fönstersakkunnig. Fuktspår och sprickor bedöms av bygg- eller fuktsakkunnig. Normalt slitage ingår inte i bedömningen."],
      ["Balkong", "Titta från säker plats. Skadat räcke, lösa delar eller fallrisk meddelas styrelsen omgående."],
      ["Ombyggnation", "Misstänkt ingrepp i bärande konstruktion bedöms av konstruktör. Att dokument saknas ska noteras, men det bevisar inte ensamt att något är fel eller otillåtet."],
    ],
    fukt: [
      "Fuktindikering är ett tillval. Gör den bara när den ingår i uppdraget och du har rätt utrustning och dokumenterad kompetens. Följ tillverkarens instruktioner.",
      "Välj tillvalet under Uppgifter. Då finns fältet vid diskbänksskåpet i köket och vid tecken på fukt i badrummet. Det finns också i separat WC och tvättstuga. Skriv exakt plats, instrument, underlag och resultat med enhet eller skala. Har lägenheten flera våtrum dokumenterar du varje plats.",
      "Resultatet påverkas av material, metall och annat. Det visar inte ensamt att en konstruktion är skadad eller skadefri och ersätter inte en fuktutredning. Vid avvikande resultat väljer du Anmärkning eller Akut risk och föreslår vidare utredning.",
    ],
    ansvarstext: [
      "Vem som ansvarar kan inte avgöras enbart genom en visuell observation. Ange ansvaret som preliminärt utifrån lagen, föreningens egna stadgar och omständigheterna. Välj Utreds när det är oklart.",
      "Underhållsansvar är inte samma sak som betalningsskyldighet eller skadeståndsansvar. Styrelsen prövar eventuella krav. Ange åtgärdsfrist först efter besked från beställaren. Datum, efterkontroll och åtgärdsstatus kan du fylla i även när tillsynen är klar.",
      "Säljaren bekräftar genom att svara på mejlet att protokollet är mottaget, inte ansvar. Spara svaret. Svarar säljaren inte noterar du det under Avsluta och lämnar ändå protokollet till beställaren.",
      "Vid efterkontroll av el, tätskikt eller bärande delar räcker det inte att titta. Begär intyg från den som gjorde arbetet.",
      "Kontrollpunkterna är inte retroaktiva krav på nybyggnadsstandard.",
    ],
    dokument: [
      "Undvik att fotografera personer, privata handlingar och föremål som inte har med kontrollen att göra.",
      "Skicka protokoll och foton bara till behöriga mottagare enligt beställarens instruktioner och på ett säkert sätt.",
      "Kom överens med föreningen om vem som får se underlaget och hur länge det ska sparas.",
    ],
    lagar: [
      ["Bostadsrättslagen (1991:614), 7 kap.", "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/bostadsrattslag-1991614_sfs-1991-614/", [
        ["7 §", "Styrelsens tillstånd krävs för ingrepp i bärande konstruktion, ändring av ledningar för avlopp, värme, gas eller vatten, ändring av ventilation, ändring av eldstad, rökkanal eller annat som påverkar brandskyddet och annan väsentlig förändring."],
        ["12 §", "Bostadsrättshavaren håller lägenheten i gott skick, om inte stadgarna säger något annat. Föreningen svarar för reparation av ledningar som den har installerat och som betjänar fler än en lägenhet, och på samma sätt för ventilationskanaler. För brand- och vattenledningsskador finns särskilda regler."],
        ["12 a §", "Föreningen kan i vissa fall åtgärda en brist på bostadsrättshavarens bekostnad, om bristen inte har rättats efter uppmaning."],
        ["13 §", "Föreningen har rätt att komma in i lägenheten för tillsyn. Från den 1 januari 2027 gäller en ny lydelse: tillträdet ska vara nödvändigt och ske på begäran, och det omfattar även tillsyn av hur lägenheten används."],
      ]],
      ["Plan- och byggförordningen (2011:338), 5 kap.", "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/plan-och-byggforordning-2011338_sfs-2011-338/", [
        ["1 §", "Byggnadens ägare ansvarar för att ventilationen kontrolleras regelbundet (OVK). En- och tvåbostadshus är undantagna från de återkommande kontrollerna."],
      ]],
      ["Elsäkerhetslagen (2016:732)", "https://data.riksdagen.se/dokument/sfs-2016-732.html", [
        ["6 §", "Den som innehar en elanläggning ska se till att den kontrolleras och är säker."],
        ["27 §", "Elinstallationsarbete får bara utföras av en auktoriserad elinstallatör eller någon som omfattas av ett elinstallationsföretags egenkontrollprogram."],
      ]],
      ["Lagen om skydd mot olyckor (2003:778), 2 kap.", "https://data.riksdagen.se/dokument/sfs-2003-778.html", [
        ["2 §", "Både ägare och nyttjanderättshavare ska i skälig omfattning ha utrustning för släckning och livräddning och förebygga brand."],
      ]],
    ],
    // Rum för rum: [nyckel, text, förklaring, teknisk kategori, { fukt: 1 = ska mätas när tillvalet är beställt, 2 = kan mätas, tillval }]
    // start = hur många av rummet som är förvalda i en ny tillsyn
    rum: [
    { typ: "hall", namn: "Hall och entré", start: 1, punkter: [
      ["dorr", "Lägenhetsdörr – synliga skador och stängning", "Stäng dörren och se att den går i lås. Notera skador på dörrblad, karm och tätningslist.", "bygg"],
      ["dorrbrand", "Lägenhetsdörr – ändringar som kan påverka brandskydd", "Till exempel utbytt dörr, brevinkast, katthål eller borttagen dörrstängare.", "brand"],
      ["varnare", "Brandvarnare – finns där tillämpligt", "Notera om brandvarnare finns och var. Om du inte har testat den, skriv det.", "brand"],
      ["central", "Elcentral – yttre synligt skick, utan öppning eller mätning", "Titta bara utifrån: hel kapsling, inga brännmärken, lucka på plats. Öppna eller mät inte. Sitter den i ett annat rum, notera det här.", "el"],
      ["don", "Ventilationsdon och luft mellan rum – öppna och utan synlig ändring", "Titta efter stängda, övertejpade, övermålade eller borttagna ventiler. Luften ska kunna gå vidare till nästa rum, ofta genom springan under dörren.", "vent"],
      ["varme", "Radiator, termostat och rör – synligt skick och enkel funktion", "Titta efter rost, dropp och skador, och efter spår av att en radiator är flyttad eller borttagen. Vrid försiktigt på termostaten om den verkar hel. Finns ingen radiator och inga spår av någon, välj Ej tillämplig.", "varme"],
      ["el", "Eluttag, takuttag, strömbrytare och kablar – synliga skador", "Titta efter trasiga uttag, lösa kablar, öppna dosor i taket och brända märken. Rör dem inte. Skador bedöms av elinstallationsföretag.", "el"],
      ["yta", "Väggar, tak och golv – tecken på fukt eller byggnadsskada", "Till exempel missfärgning, bubblor i färgen eller större sprickor.", "fukt"],
    ] },
    { typ: "kok", namn: "Kök", start: 1, punkter: [
      ["flakt", "Köksfläkt – typ och synlig anslutning till husets system", "Titta efter om fläkten är en kolfilterfläkt, en spiskåpa kopplad till husets ventilation eller en fläkt med egen motor. En egen motor kopplad till husets gemensamma kanal kan störa ventilationen hos grannar. Exempel: ”Kolfilterfläkt, ej ansluten till kanal.”", "vent"],
      ["don", "Frånluft och luft mellan rum – öppet och utan synlig ändring", "Frånluftsdonet är ventilen där luften sugs ut, ofta i taket eller högt på väggen. Det ska vara öppet och får inte vara övertejpat, igensatt eller utbytt. Luften ska också kunna gå in till köket, ofta genom springan under dörren.", "vent"],
      ["varme", "Radiator, termostat och rör – synligt skick och enkel funktion", "Titta efter rost, dropp och skador, och efter spår av att en radiator är flyttad eller borttagen. Vrid försiktigt på termostaten om den verkar hel. Finns ingen radiator och inga spår av någon, välj Ej tillämplig.", "varme"],
      ["fukt", "Diskbänksskåp – fuktspår, svällning eller lukt", "Be säljaren flytta undan så att du ser botten och bakre väggen. Titta efter missfärgning, svälld skiva och känn efter lukt. Vid misstanke behövs fuktsakkunnig.", "fukt", { fukt: 1 }],
      ["vatten", "Vattenledningar och kopplingar – synliga läckage eller skador", "Följ rören så långt du ser dem. Titta efter dropp, rost, ärg och lösa rör. Pågående läckage är Akut risk.", "va"],
      ["avlopp", "Avloppsrör och vattenlås – synliga läckage eller skador", "Titta efter dropp, fukt under vattenlåset och lösa kopplingar. Rör inget som sitter löst.", "va"],
      ["blandare", "Blandare, diskbänk och anslutningar – synlig skada eller läckage", "Titta runt blandarens fäste, kopplingarna under diskbänken och fogen mot väggen. Notera dropp, glapp och skador där vatten kan tränga ner.", "va"],
      ["disk", "Diskmaskin – anslutning, avstängning och läckageskydd", "Titta på slangarna och var de är anslutna. Kranen som stänger av vattnet ska gå att nå utan verktyg. Finns ett droppskydd under maskinen syns ett läckage fram på golvet. Finns ingen diskmaskin, välj Ej tillämplig.", "va"],
      ["kyl", "Kyl och frys med vattenanslutning – koppling och läckageskydd", "Gäller kyl eller frys med ismaskin eller vattenautomat. Finns ingen vattenanslutning, välj Ej tillämplig.", "va"],
      ["el", "Eluttag, takuttag, strömbrytare och kablar – synliga skador", "Titta efter trasiga uttag, lösa kablar, öppna dosor i taket och brända märken. Rör dem inte. Skador bedöms av elinstallationsföretag.", "el"],
      ["fonster", "Fönster – synligt skick och enkel öppning", "Titta efter röta, sprickor, kondens mellan glasen och fuktspår i karmen. Öppna och stäng om det går säkert. Tvinga inget. Finns inget fönster, välj Ej tillämplig.", "bygg"],
      ["andrat", "Tecken på flyttat kök eller ändrad ledningsdragning", "Till exempel pluggade rör, lagningar i golvet eller vatten och avlopp på en annan vägg än på ursprunglig ritning.", "ombygg"],
    ] },
    { typ: "badrum", namn: "Badrum", start: 1, punkter: [
      ["brunn", "Golvbrunn – åtkomlighet, synligt skick och anslutning", "Går brunnen att komma åt och rengöra? Titta efter sprickor, rost och glipor där golvet möter brunnen. En brunn som du inte kommer åt är Ej kontrollerad, inte Utan anmärkning.", "va"],
      ["golv", "Golv och tröskel – synliga sprickor, släpp eller skador", "Titta efter sprickor, släppta plattor eller skarvar och missfärgning, särskilt vid brunnen och i duschen. Du bedömer inte tätskiktet under. Titta också om vatten kan rinna ut över tröskeln.", "fukt"],
      ["vagg", "Väggbeklädnad – synliga sprickor, släpp eller skador", "Titta efter sprickor, släppta plattor, öppna skarvar och hål som inte är tätade, särskilt i duschen. Du bedömer inte tätskiktet bakom.", "fukt"],
      ["genom", "Rörgenomföringar – synliga avvikelser och skador", "Där rör går genom golv eller vägg. Titta efter glipor, sprucken tätning och hål som inte är tätade, särskilt i duschen.", "fukt"],
      ["ror", "Rör, infästningar och kopplingar – synligt skick", "Titta efter rost, dropp och rör som sitter löst eller saknar klamring.", "va"],
      ["blandare", "Blandare i dusch, badkar och tvättställ – synliga läckage eller skador", "Titta efter dropp från blandare, slang och kopplingar, och efter lösa infästningar i väggen.", "va"],
      ["wc", "WC-stol och anslutning – synligt läckage eller instabilitet", "Titta efter vatten på golvet runt stolen, rinnande vatten i skålen och om stolen sitter löst. Finns ingen WC här, välj Ej tillämplig.", "va"],
      ["handfat", "Handfat, avlopp och vattenlås – synligt läckage", "Titta efter dropp under handfatet, lösa kopplingar och om handfatet sitter löst.", "va"],
      ["fukt", "Tecken på fukt – fläckar, avvikande lukt eller svällning", "Titta vid golvvinkel, tröskel, dörrkarm och runt rör. Känn efter lukt. Skriv exakt plats. Vid misstanke behövs fuktsakkunnig.", "fukt", { fukt: 1 }],
      ["don", "Ventilationsdon – synlig blockering, ändring eller fläkt", "Ventilen ska vara öppen. En egen fläkt som satts in i husets kanal kan störa ventilationen i andra lägenheter.", "vent"],
      ["varme", "Radiator och handdukstork – synliga läckage och ändringar", "Titta efter rost och dropp vid kopplingar och ventiler. Skriv om torken är vattenburen eller elektrisk, och om något är flyttat eller borttaget. Finns ingen, välj Ej tillämplig.", "varme"],
      ["el", "Elinstallationer – synliga skador eller avvikande placering", "Till exempel trasiga uttag, lösa kablar eller ett uttag nära duschen. Du gör bara en synlig kontroll, en elektriker avgör om det är rätt utfört.", "el"],
      ["tvatt", "Tvättmaskin – anslutning, avstängning och läckagerisk", "Titta på slangar, kopplingar och avlopp. Notera klämda, spruckna eller lösa slangar. Kranen som stänger av vattnet ska gå att nå. Finns ingen tvättmaskin, välj Ej tillämplig.", "va"],
      ["tumlare", "Torktumlare – typ och synlig eventuell ventilationsanslutning", "Kondenstumlare och värmepumpstumlare behöver ingen kanal. En frånluftstumlare blåser ut fuktig luft och ska inte vara kopplad till husets ventilation utan godkännande. Finns ingen torktumlare, välj Ej tillämplig.", "vent"],
    ] },
    { typ: "wc", namn: "Separat WC", start: 0, punkter: [
      ["yta", "Golv och väggar – synliga skador eller fuktspår", "Titta efter sprickor, missfärgning och svälld golvvinkel, särskilt bakom stolen och under handfatet.", "fukt", { fukt: 2 }],
      ["brunn", "Golvbrunn och rörgenomföringar – synliga avvikelser", "Går brunnen att komma åt? Titta efter sprickor, rost och glipor runt rören. En brunn som du inte kommer åt är Ej kontrollerad, inte Utan anmärkning. Finns ingen brunn, bedöm bara rören.", "va"],
      ["wc", "WC-stol och anslutning – synligt läckage eller instabilitet", "Titta efter vatten på golvet runt stolen, rinnande vatten i skålen och om stolen sitter löst.", "va"],
      ["handfat", "Handfat, blandare, avlopp och vattenlås – synligt läckage", "Titta efter dropp under handfatet, lösa kopplingar och om handfatet sitter löst.", "va"],
      ["don", "Ventilationsdon – synlig blockering, ändring eller fläkt", "Ventilen ska vara öppen. En egen fläkt som satts in i husets kanal kan störa ventilationen i andra lägenheter.", "vent"],
      ["varme", "Radiator och handdukstork – synliga läckage och ändringar", "Titta efter rost och dropp vid kopplingar och ventiler. Skriv om torken är vattenburen eller elektrisk, och om något är flyttat eller borttaget. Finns ingen, välj Ej tillämplig.", "varme"],
      ["el", "Elinstallationer – synliga skador eller avvikande placering", "Till exempel trasiga uttag, lösa kablar eller ett uttag nära duschen. Du gör bara en synlig kontroll, en elektriker avgör om det är rätt utfört.", "el"],
    ] },
    { typ: "tvatt", namn: "Separat tvättstuga", start: 0, punkter: [
      ["maskin", "Tvättmaskin – synliga anslutningar och läckage", "Titta på slangar, kopplingar och avlopp. Notera klämda, spruckna eller lösa slangar.", "va"],
      ["kran", "Avstängningsventil – åtkomlighet", "Kranen som stänger av vattnet till tvättmaskinen. Man ska kunna nå den utan att flytta maskinen.", "va"],
      ["tumlare", "Torktumlare – typ och synlig eventuell ventilationsanslutning", "Kondenstumlare och värmepumpstumlare behöver ingen kanal. En frånluftstumlare blåser ut fuktig luft och ska inte vara kopplad till husets ventilation utan godkännande.", "vent"],
      ["brunn", "Golvbrunn/avlopp – synliga skador och åtkomlighet", "Går brunnen eller avloppet att komma åt och rengöra? Titta efter skador och tecken på stopp.", "va"],
      ["golv", "Golv, väggar och läckageskydd – synliga risktecken", "Titta efter fuktspår, skadat golv och om ett läckage skulle synas.", "fukt", { fukt: 2 }],
      ["don", "Ventilationsdon – synlig blockering, ändring eller fläkt", "Ventilen ska vara öppen. En egen fläkt som satts in i husets kanal kan störa ventilationen i andra lägenheter.", "vent"],
      ["varme", "Radiator och handdukstork – synliga läckage och ändringar", "Titta efter rost och dropp vid kopplingar och ventiler. Skriv om torken är vattenburen eller elektrisk, och om något är flyttat eller borttaget. Finns ingen, välj Ej tillämplig.", "varme"],
      ["el", "Elinstallationer – synliga skador eller avvikande placering", "Till exempel trasiga uttag, lösa kablar eller ett uttag nära duschen. Du gör bara en synlig kontroll, en elektriker avgör om det är rätt utfört.", "el"],
    ] },
    { typ: "vardagsrum", namn: "Vardagsrum", start: 1, punkter: [
      ["don", "Ventilationsdon och luft mellan rum – öppna och utan synlig ändring", "Titta efter stängda, övertejpade, övermålade eller borttagna ventiler. Luften ska kunna gå vidare till nästa rum, ofta genom springan under dörren.", "vent"],
      ["varme", "Radiator, termostat och rör – synligt skick och enkel funktion", "Titta efter rost, dropp och skador, och efter spår av att en radiator är flyttad eller borttagen. Vrid försiktigt på termostaten om den verkar hel. Finns ingen radiator och inga spår av någon, välj Ej tillämplig.", "varme"],
      ["el", "Eluttag, takuttag, strömbrytare och kablar – synliga skador", "Titta efter trasiga uttag, lösa kablar, öppna dosor i taket och brända märken. Rör dem inte. Skador bedöms av elinstallationsföretag.", "el"],
      ["fonster", "Fönster – synligt skick och enkel öppning", "Titta efter röta, sprickor, kondens mellan glasen och fuktspår i karmen. Öppna och stäng om det går säkert. Tvinga inget. Finns inget fönster, välj Ej tillämplig.", "bygg"],
      ["yta", "Väggar, tak och golv – tecken på fukt eller byggnadsskada", "Till exempel missfärgning, bubblor i färgen eller större sprickor.", "fukt"],
    ] },
    { typ: "sovrum", namn: "Sovrum", start: 1, punkter: [
      ["don", "Ventilationsdon och luft mellan rum – öppna och utan synlig ändring", "Titta efter stängda, övertejpade, övermålade eller borttagna ventiler. Luften ska kunna gå vidare till nästa rum, ofta genom springan under dörren.", "vent"],
      ["varme", "Radiator, termostat och rör – synligt skick och enkel funktion", "Titta efter rost, dropp och skador, och efter spår av att en radiator är flyttad eller borttagen. Vrid försiktigt på termostaten om den verkar hel. Finns ingen radiator och inga spår av någon, välj Ej tillämplig.", "varme"],
      ["el", "Eluttag, takuttag, strömbrytare och kablar – synliga skador", "Titta efter trasiga uttag, lösa kablar, öppna dosor i taket och brända märken. Rör dem inte. Skador bedöms av elinstallationsföretag.", "el"],
      ["fonster", "Fönster – synligt skick och enkel öppning", "Titta efter röta, sprickor, kondens mellan glasen och fuktspår i karmen. Öppna och stäng om det går säkert. Tvinga inget. Finns inget fönster, välj Ej tillämplig.", "bygg"],
      ["yta", "Väggar, tak och golv – tecken på fukt eller byggnadsskada", "Till exempel missfärgning, bubblor i färgen eller större sprickor.", "fukt"],
    ] },
    { typ: "ovrigt", namn: "Övrigt utrymme", start: 0, punkter: [
      ["don", "Ventilationsdon och luft mellan rum – öppna och utan synlig ändring", "Titta efter stängda, övertejpade, övermålade eller borttagna ventiler. Luften ska kunna gå vidare till nästa rum, ofta genom springan under dörren.", "vent"],
      ["varme", "Radiator, termostat och rör – synligt skick och enkel funktion", "Titta efter rost, dropp och skador, och efter spår av att en radiator är flyttad eller borttagen. Vrid försiktigt på termostaten om den verkar hel. Finns ingen radiator och inga spår av någon, välj Ej tillämplig.", "varme"],
      ["el", "Eluttag, takuttag, strömbrytare och kablar – synliga skador", "Titta efter trasiga uttag, lösa kablar, öppna dosor i taket och brända märken. Rör dem inte. Skador bedöms av elinstallationsföretag.", "el"],
      ["fonster", "Fönster – synligt skick och enkel öppning", "Titta efter röta, sprickor, kondens mellan glasen och fuktspår i karmen. Öppna och stäng om det går säkert. Tvinga inget. Finns inget fönster, välj Ej tillämplig.", "bygg"],
      ["yta", "Väggar, tak och golv – tecken på fukt eller byggnadsskada", "Till exempel missfärgning, bubblor i färgen eller större sprickor.", "fukt"],
    ] },
    { typ: "balkong", namn: "Balkong eller uteplats", start: 1, punkter: [
      ["racke", "Balkongräcke – synligt skick, utan belastningsprov", "Titta efter rost, sprickor och lösa delar. Belasta eller ryck inte i räcket.", "bygg"],
      ["golv", "Balkong/uteplats – synliga skador, infästningar i fasaden och avrinning", "Titta efter sprickor, rost och lösa delar, om vattnet kan rinna undan och om något är fäst i fasaden utan tillstånd. Stå på en säker plats.", "bygg"],
      ["inglasning", "Inglasning, markis, parabol eller fasadändring – kontroll mot tillstånd", "Sådant kräver ofta föreningens tillstånd. Exempel: ”Markis monterad, inget tillstånd uppvisat.”", "ombygg"],
    ] },
    ],
    // punkter som gäller hela lägenheten och alltid är med
    helheten:
    { typ: "over", namn: "Hela lägenheten", start: 1, punkter: [
      ["plan", "Ändrad planlösning – jämför tillgänglig ritning", "Jämför med ursprunglig planritning om du har den. Exempel: ”Vägg mellan kök och vardagsrum borttagen.”", "ombygg"],
      ["barande", "Misstänkt ingrepp i bärande konstruktion", "Till exempel en borttagen eller öppnad vägg som kan vara bärande, eller nya sprickor i närheten. Skriv det som en misstanke, en konstruktör får bedöma.", "ombygg"],
      ["installation", "Ändringar i vatten, avlopp, ventilation, värme eller gas", "Till exempel flyttat kök, nytt badrum eller borttagen gasledning. Skriv vad som ändrats och var.", "ombygg"],
      ["dokument", "Renoveringar och tillgänglig dokumentation", "Notera vad som är renoverat, ungefär när, vem som utförde arbetet och vilka handlingar du har fått se. Exempel på handlingar:\n• Våtrumsintyg\n• Kvalitetsdokument från badrumsrenovering\n• Dokumentation av VVS-installationer\n• Styrelsens godkännande av ombyggnation\n• Ursprunglig planritning\nSaknas något, skriv till exempel ”Badrum renoverat cirka 2018, våtrumsintyg ej uppvisat.”", "ombygg"],
      ["flakt", "Extra fläktar eller ändrade kanaler – förenlighet behöver verifieras", "Till exempel badrumsfläkt med egen motor, flyttade ventiler eller nya kanaler. Skriv vad du ser. Om det passar husets system avgörs av ventilationskunnig.", "vent"],
      ["ovk", "Kvarstående lägenhetsspecifik OVK-anmärkning enligt tillgängligt underlag", "OVK är den obligatoriska ventilationskontrollen. Se efter i senaste protokollet om lägenheten har en anmärkning som inte är åtgärdad. Saknas protokoll, välj Ej kontrollerad.", "vent"],
      ["golvvarme", "Golvvärme/handdukstork – typ och eventuell påverkan på gemensamt system", "Vattenburen golvvärme eller handdukstork kan vara kopplad till husets värme eller varmvatten och påverka andra lägenheter. Elektrisk gör inte det. Exempel: ”Elburen golvvärme i badrum.” Finns inget sådant, välj Ej tillämplig.", "varme"],
      ["genom", "Synliga förändringar av genomföringar eller brandavskiljning", "Till exempel otätade hål runt rör och kablar i väggar mot grannar eller trapphus.", "brand"],
      ["ovrigt", "Övriga synliga risker eller avvikelser som berör fastigheten", "Sådant som inte passar under någon annan punkt men som föreningen behöver veta.", "bygg"],
      ["forrad", "Förråd och föreningens tillhörande utrustning – synligt skick", "Till exempel förråd, brevlåda eller annat som hör till lägenheten men ägs av föreningen.", "bygg", { tillval: "forrad" }],
      ["nycklar", "Nycklar/taggar – antal enligt föreningens rutin", "Skriv antal och typ. Exempel: ”3 nycklar, 2 taggar.”", "bygg", { tillval: "nycklar" }],
    ] },
    // den äldre uppdelningen, bara för tillsyner som påbörjades före rum för rum
    omraden: [
      { id: "kok", namn: "Kök", punkter: [
        ["01", "Köksfläkt/spiskåpa – typ och förenlig anslutning till husets system", "Titta efter om fläkten är en kolfilterfläkt, en spiskåpa kopplad till husets ventilation eller en fläkt med egen motor. En egen motor kopplad till husets gemensamma kanal kan störa ventilationen hos grannar. Exempel: ”Kolfilterfläkt, ej ansluten till kanal.”"],
        ["02", "Frånluftsdon – öppet, åtkomligt och utan synlig ändring", "Frånluftsdonet är ventilen där luften sugs ut, ofta i taket eller högt på väggen. Det ska vara öppet och får inte vara övertejpat, igensatt eller utbytt."],
        ["03", "Tilluft/överluft – synlig blockering eller ändring", "Tilluft är där frisk luft kommer in, till exempel en ventil vid fönstret. Överluft är springan eller gallret där luften går vidare mellan rummen, ofta under dörren."],
        ["04", "Diskbänkskåp – synliga fuktspår, svällning eller lukt", "Be säljaren flytta undan så att du ser botten och bakre väggen. Titta efter missfärgning, svälld skiva och känn efter lukt. Vid misstanke behövs fuktsakkunnig."],
        ["05", "Vattenledningar och kopplingar – synliga läckage eller skador", "Följ rören så långt du ser dem. Titta efter dropp, rost, ärg och lösa rör. Pågående läckage är Akut risk."],
        ["06", "Avloppsrör och vattenlås – synliga läckage eller skador", "Titta efter dropp, fukt under vattenlåset och lösa kopplingar. Rör inget som sitter löst."],
        ["07", "Blandare, diskbänk och anslutningar – synlig skada eller läckage", "Titta runt blandarens fäste, kopplingarna under diskbänken och fogen mot väggen. Notera dropp, glapp och skador där vatten kan tränga ner."],
        ["08", "Avstängning till diskmaskin – finns och är åtkomlig", "Kranen som stänger av vattnet till diskmaskinen, oftast på blandaren eller i skåpet under diskhon. Man ska kunna nå den utan verktyg."],
        ["09", "Diskmaskin – synlig vatten- och avloppsanslutning", "Titta på slangarna och var de är anslutna. Notera klämda, spruckna eller lösa slangar."],
        ["10", "Diskmaskin – synligt läckageskydd där åtkomligt", "Till exempel ett droppskydd under maskinen som leder fram ett läckage så att det syns. Kan du inte se under maskinen, välj Ej kontrollerad och skriv varför."],
        ["11", "Kyl/frys med vattenanslutning – synligt läckageskydd och koppling", "Gäller kyl eller frys med ismaskin eller vattenautomat. Finns ingen vattenanslutning, välj Ej tillämplig."],
        ["12", "Eluttag, kablar och anslutningar – synliga skador", "Titta efter trasiga uttag, lösa kablar och brända märken. Rör dem inte. Skador bedöms av elinstallationsföretag."],
        ["13", "Tecken på flyttat kök eller ändrad ledningsdragning", "Till exempel pluggade rör, lagningar i golvet eller vatten och avlopp på en annan vägg än på ursprunglig ritning."],
      ] },
      { id: "badrum-dusch", namn: "Badrum/dusch", punkter: [
        ["14", "Golvbrunn – åtkomlighet, synliga skador och skick", "Går brunnen att komma åt och rengöra? Titta efter sprickor, rost och tätskikt som släppt."],
        ["15", "Golvbrunnens anslutning – synliga avvikelser vid åtkomlig del", "Där golvets tätskikt möter brunnen, ofta med en klämring. Titta bara på det som syns när silen är lyft."],
        ["16", "Golvbeklädnad – synliga sprickor, släpp eller skador", "Titta efter sprickor, släppta plattor eller skarvar och missfärgning, särskilt vid brunnen och i duschen. Du bedömer inte tätskiktet under."],
        ["17", "Väggbeklädnad – synliga sprickor, släpp eller skador", "Titta efter sprickor, släppta plattor, öppna skarvar och hål som inte är tätade, särskilt i duschen. Du bedömer inte tätskiktet bakom."],
        ["18", "Tröskel och övergång till annat rum – synliga avvikelser", "Titta efter skador, fuktspår och om vatten kan rinna ut till rummet utanför."],
        ["19", "Rörgenomföringar – synliga avvikelser och skador", "Där rör går genom golv eller vägg. Titta efter glipor, sprucken tätning och hål som inte är tätade, särskilt i duschen."],
        ["20", "Rör, infästningar och kopplingar – synligt skick", "Titta efter rost, dropp och rör som sitter löst eller saknar klamring."],
        ["21", "Blandare i dusch, badkar och tvättställ – synliga läckage eller skador", "Titta efter dropp från blandare, slang och kopplingar, och efter lösa infästningar i väggen."],
        ["22", "WC-stol och anslutning – synligt läckage eller instabilitet", "Titta efter vatten på golvet runt stolen, rinnande vatten i skålen och om stolen sitter löst."],
        ["23", "Handfat, avlopp och vattenlås – synligt läckage", "Titta efter dropp under handfatet, lösa kopplingar och om handfatet sitter löst."],
        ["24", "Fuktspår, missfärgning, avvikande lukt eller svällning", "Titta vid golvvinkel, tröskel, dörrkarm och runt rör. Känn efter lukt. Skriv exakt plats. Vid misstanke behövs fuktsakkunnig."],
        ["25", "Ventilationsdon – synlig blockering, ändring eller fläkt", "Ventilen ska vara öppen. En egen fläkt som satts in i husets kanal kan störa ventilationen i andra lägenheter."],
        ["26", "Radiator/handdukstork – synliga läckage och ändringar", "Titta efter rost och dropp vid kopplingar och ventiler. Skriv om torken är vattenburen eller elektrisk, och om något är flyttat eller borttaget."],
        ["27", "Elinstallationer – synliga skador eller avvikande placering", "Till exempel trasiga uttag, lösa kablar eller ett uttag nära duschen. Du gör bara en synlig kontroll, en elektriker avgör om det är rätt utfört."],
      ] },
      { id: "extra-wc-vatrum", namn: "Extra WC/våtrum", punkter: [
        ["28", "Golv och vägg – synliga skador eller fuktspår", "Samma kontroll som i badrummet. Skriv vilket rum det gäller."],
        ["29", "Golvbrunn och rörgenomföringar – synliga avvikelser", "Går brunnen att komma åt? Titta efter sprickor, rost och glipor runt rören. En brunn som du inte kommer åt är Ej kontrollerad, inte Utan anmärkning."],
        ["30", "WC, handfat, blandare och avlopp – synliga läckage", "Samma kontroll som i badrummet. Titta efter dropp, lösa kopplingar och vatten på golvet."],
        ["31", "Ventilation och värme – synlig ändring eller blockering", "Ventilen ska vara öppen. Titta också efter flyttad, borttagen eller läckande radiator."],
      ] },
      { id: "tvattutrymme", namn: "Tvättutrymme", punkter: [
        ["32", "Tvättmaskin – synliga anslutningar och läckage", "Gäller även när maskinen står i badrummet eller köket. Titta på slangar, kopplingar och avlopp. Finns ingen tvättmaskin, välj Ej tillämplig."],
        ["33", "Avstängningsventil – åtkomlighet", "Kranen som stänger av vattnet till tvättmaskinen. Man ska kunna nå den utan att flytta maskinen."],
        ["34", "Golvbrunn/avlopp – synliga skador och åtkomlighet", "Går brunnen eller avloppet att komma åt och rengöra? Titta efter skador och tecken på stopp."],
        ["35", "Golv, väggar och läckageskydd – synliga risktecken", "Titta efter fuktspår, skadat golv och om ett läckage skulle synas. Skriv vilket rum det gäller."],
        ["36", "Torktumlare – typ och synlig eventuell ventilationsanslutning", "Kondenstumlare och värmepumpstumlare behöver ingen kanal. En frånluftstumlare blåser ut fuktig luft och ska inte vara kopplad till husets ventilation utan godkännande."],
      ] },
      { id: "ventilation", namn: "Ventilation", punkter: [
        ["37", "Tilluftsdon i bostadsrum – synliga ändringar eller blockering", "Gå igenom alla sovrum och vardagsrum. Titta efter stängda, övertejpade, övermålade eller borttagna ventiler. Skriv vilket rum det gäller."],
        ["38", "Frånluftsdon i övriga utrymmen – synliga ändringar eller blockering", "Gäller till exempel klädkammare och förråd i lägenheten. Ventilen ska vara öppen och inte utbytt."],
        ["39", "Överluft mellan rum – synliga hinder", "Luften ska kunna gå från sovrum och vardagsrum till kök och badrum. Titta efter springor eller galler som täppts till."],
        ["40", "Extra fläktar eller ändrade kanaler – förenlighet behöver verifieras", "Till exempel badrumsfläkt med egen motor, flyttade ventiler eller nya kanaler. Skriv vad du ser. Om det passar husets system avgörs av ventilationskunnig."],
        ["41", "Kvarstående lägenhetsspecifik OVK-anmärkning enligt tillgängligt underlag", "OVK är den obligatoriska ventilationskontrollen. Se efter i senaste protokollet om lägenheten har en anmärkning som inte är åtgärdad. Saknas protokoll, välj Ej kontrollerad."],
      ] },
      { id: "varme", namn: "Värme", punkter: [
        ["42", "Radiatorer i alla rum, även kök – synliga läckage, korrosion eller skador", "Gå igenom alla rum. Titta efter rost, dropp vid kopplingar och skador. Skriv vilket rum det gäller."],
        ["43", "Termostater, ventiler, värmerör och infästning – synligt skick och enkel funktion", "Vrid försiktigt på termostaten och se att den går att ställa om. Rör inget som verkar skadat. Titta efter läckage, rost och ventiler eller termostater som är trasiga eller saknas."],
        ["44", "Ändrade, borttagna eller flyttade radiatorer", "Titta efter pluggade rör, tomma fästen eller radiatorer som inte liknar de andra. Fråga säljaren om något är ändrat och om föreningen har godkänt det."],
        ["45", "Golvvärme/handdukstork – typ och eventuell påverkan på gemensamt system", "Vattenburen golvvärme eller handdukstork kan vara kopplad till husets värme eller varmvatten och påverka andra lägenheter. Elektrisk gör inte det. Exempel: ”Elburen golvvärme i badrum.”"],
      ] },
      { id: "byggnadsdelar", namn: "Byggnadsdelar", punkter: [
        ["46", "Fönster – synliga skador på karm, båge och glas", "Titta efter röta, sprickor, kondens mellan glasen och fuktspår i karmen. Skriv vilket rum det gäller."],
        ["47", "Fönster – enkel öppningsfunktion där möjligt", "Öppna och stäng om det går säkert. Notera fönster som kärvar, inte går att stänga eller saknar spärr. Tvinga inget."],
        ["48", "Entrédörr – synliga skador och stängningsfunktion", "Stäng dörren och se att den går i lås. Notera skador på dörrblad, karm och tätningslist."],
        ["49", "Skador på väggar/tak som tyder på fukt eller byggnadsskada", "Till exempel missfärgning, bubblor i färgen eller större sprickor."],
        ["50", "Balkong/uteplats – synliga skador, infästningar i fasaden och avrinning", "Titta efter sprickor, rost och lösa delar, om vattnet kan rinna undan och om något är fäst i fasaden utan tillstånd. Stå på en säker plats."],
        ["51", "Balkongräcke – synligt skick, utan belastningsprov", "Titta efter rost, sprickor och lösa delar. Belasta eller ryck inte i räcket."],
        ["52", "Inglasning, markis, parabol eller fasadändring – kontroll mot tillstånd", "Sådant kräver ofta föreningens tillstånd. Exempel: ”Markis monterad, inget tillstånd uppvisat.”"],
      ] },
      { id: "el-brandskydd", namn: "El/brandskydd", punkter: [
        ["53", "Synliga skador på vägguttag, takuttag, strömbrytare och kablar i övriga rum", "Gå igenom alla rum. Titta efter trasiga uttag, lösa kablar, öppna dosor i taket och brända märken. Rör dem inte."],
        ["54", "Elcentral – yttre synligt skick, utan öppning eller mätning", "Titta bara utifrån: hel kapsling, inga brännmärken, lucka på plats. Öppna eller mät inte."],
        ["55", "Brandvarnare – finns där tillämpligt, funktion ej verifierad", "Notera om brandvarnare finns och var. Om du inte har testat den, skriv det."],
        ["56", "Entrédörr – synliga ändringar som kan påverka brandskydd", "Till exempel utbytt dörr, brevinkast, katthål eller borttagen dörrstängare."],
        ["57", "Synliga förändringar av genomföringar eller brandavskiljning", "Till exempel otätade hål runt rör och kablar i väggar mot grannar eller trapphus."],
      ] },
      { id: "ombyggnation", namn: "Ombyggnation", punkter: [
        ["58", "Ändrad planlösning – jämför tillgänglig ritning", "Jämför med ursprunglig planritning om du har den. Exempel: ”Vägg mellan kök och vardagsrum borttagen.”"],
        ["59", "Misstänkt ingrepp i bärande konstruktion", "Till exempel en borttagen eller öppnad vägg som kan vara bärande, eller nya sprickor i närheten. Skriv det som en misstanke, en konstruktör får bedöma."],
        ["60", "Ändringar i vatten, avlopp, ventilation, värme eller gas", "Till exempel flyttat kök, nytt badrum eller borttagen gasledning. Skriv vad som ändrats och var."],
        ["61", "Renoveringar och tillgänglig dokumentation", "Notera vad som är renoverat, ungefär när, vem som utförde arbetet och vilka handlingar du har fått se. Exempel på handlingar:\n• Våtrumsintyg\n• Kvalitetsdokument från badrumsrenovering\n• Dokumentation av VVS-installationer\n• Styrelsens godkännande av ombyggnation\n• Ursprunglig planritning\nSaknas något, skriv till exempel ”Badrum renoverat cirka 2018, våtrumsintyg ej uppvisat.”"],
      ] },
      { id: "ovrigt", namn: "Övrigt", punkter: [
        ["62", "Förråd och föreningens tillhörande utrustning – synligt skick", "Till exempel förråd, brevlåda eller annat som hör till lägenheten men ägs av föreningen."],
        ["63", "Nycklar/taggar – antal enligt föreningens rutin", "Skriv antal och typ. Exempel: ”3 nycklar, 2 taggar.”"],
        ["64", "Övriga synliga risker eller avvikelser som berör fastigheten", "Sådant som inte passar under någon annan punkt men som föreningen behöver veta."],
      ] },
    ],
  },
};

const STATUS = {
  ua: { kort: "Utan anmärkning", namn: "UA – utan synlig anmärkning", hjalp: "Inga synliga avvikelser vid den kontroll som faktiskt utförts." },
  anm: { kort: "Anmärkning", namn: "Anmärkning", hjalp: "Synlig avvikelse eller risk som bör utredas eller åtgärdas." },
  akut: { kort: "Akut risk", namn: "Akut risk", hjalp: "Synlig omständighet som kan innebära omedelbar eller allvarlig risk. Underrätta beställaren skyndsamt, inte bara i protokollet." },
  ejk: { kort: "Ej kontrollerad", namn: "Ej kontrollerad", hjalp: "Kontroll kunde inte göras eller ingick inte i uppdraget. Ange orsak." },
  ejt: { kort: "Ej tillämplig", namn: "Ej tillämplig", hjalp: "Kontrollpunkten är inte relevant för lägenheten." },
};
const VENTILATION = ["S", "F", "FX", "FT", "FTX", "Annat", "Okänt"];
const ANSVAR = ["Utreds", "BRF", "Bostadsrättshavare", "Delat", "Ej aktuellt"];
const EFTERKONTROLL = ["Ja", "Nej", "Bedöms av styrelsen"];
const FUKT = ["Ingen avvikande indikation", "Avvikande indikation"]; // tomt = ej utförd
const KATEGORI = { va: "Vatten och avlopp", fukt: "Fukt och ytskikt", vent: "Ventilation", varme: "Värme", el: "El", brand: "Brandskydd", bygg: "Byggnadsdelar och övrigt", ombygg: "Ombyggnader och tillstånd" };
const TILLVAL = { fukt: "Fuktindikering", funktion: "Enkel funktionskontroll", dok: "Fördjupad dokumentationskontroll", forrad: "Förråd", nycklar: "Nycklar och taggar", efter: "Efterkontroll" };
const PUNKTKONTROLL = ["Ja", "Nej", "Utreds"];
const ATGARDSSTATUS = ["Ej påbörjad", "Pågår", "Inväntar beslut", "Åtgärdad, ej verifierad", "Verifierad", "Ej aktuell"];
const MOTTAGET = ["Protokollet är mejlat, inväntar svar", "Mottagandet är bekräftat via mejl", "Inget svar trots påminnelse", "Säljaren vill inte bekräfta"];
