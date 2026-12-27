// Gerundete Durchschnittswerte pro 100 g/ml: Name | kcal | Eiweiß | Kohlenhydrate | Fett | übliche Portion in g
const BASIS = `Apfel|54|0.3|12|0.2|150
Banane|93|1.1|20|0.3|120
Birne|57|0.4|13|0.2|160
Orange|47|0.9|9|0.2|180
Mandarine|50|0.7|10|0.3|70
Erdbeeren|33|0.8|6|0.4|150
Heidelbeeren|46|0.7|9|0.6|125
Himbeeren|43|1.3|5|0.3|125
Trauben|70|0.7|16|0.3|150
Kiwi|61|1|11|0.6|80
Ananas|55|0.5|12|0.2|125
Mango|62|0.6|13|0.4|150
Wassermelone|37|0.6|8|0.2|250
Avocado|160|2|2|15|100
Tomate|18|0.9|3|0.2|100
Gurke|13|0.6|2|0.2|150
Paprika rot|35|1.1|6|0.4|150
Karotte|38|0.9|7|0.2|80
Brokkoli|34|3.3|3|0.3|200
Blumenkohl|25|2|3|0.3|200
Zucchini|19|1.6|2|0.3|200
Spinat|23|2.9|1|0.4|150
Kopfsalat|14|1.3|1|0.2|80
Zwiebel|40|1.2|8|0.2|60
Champignons|22|3|1|0.3|100
Mais (Dose)|85|3|15|1.4|100
Erbsen|80|5.5|11|0.5|150
Grüne Bohnen|33|2|5|0.2|150
Kartoffeln gekocht|72|2|15|0.1|200
Bratkartoffeln|140|2.5|19|6|250
Pommes frites|290|3.8|36|14|150
Kartoffelpüree|90|2|13|3|200
Süßkartoffel gekocht|80|1.5|17|0.1|200
Nudeln gekocht|150|5.5|29|1|200
Nudeln roh|355|12.5|71|1.5|100
Vollkornnudeln gekocht|140|6|26|1.2|200
Reis gekocht|130|2.7|28|0.3|180
Reis roh|350|7|78|0.7|60
Couscous gekocht|112|3.8|22|0.2|180
Quinoa gekocht|120|4.4|21|1.9|180
Linsen gekocht|116|9|17|0.4|200
Kidneybohnen (Dose)|100|7|14|0.6|120
Kichererbsen (Dose)|125|7|17|2.5|120
Haferflocken|370|13.5|59|7|50
Müsli mit Früchten|350|9|63|6|60
Cornflakes|378|7|84|0.9|40
Brötchen|270|9|54|1.5|60
Vollkornbrot|210|7|39|1.3|50
Mischbrot|225|6.5|45|1.2|50
Toastbrot|265|8|48|4|25
Laugenbrezel|290|9|55|3|85
Croissant|410|8|44|22|60
Butter|741|0.7|0.6|83|10
Margarine|710|0.2|0.4|80|10
Marmelade|250|0.4|61|0.1|20
Honig|325|0.4|81|0|20
Nuss-Nougat-Creme|540|6|57|31|20
Erdnussbutter|610|25|14|50|20
Milch 3,5 %|65|3.4|4.8|3.5|200
Milch 1,5 %|47|3.5|4.9|1.5|200
Haferdrink|45|0.8|7|1.4|200
Naturjoghurt 3,5 %|65|3.9|4.5|3.5|150
Fruchtjoghurt|95|3.5|14|2.7|150
Skyr natur|63|11|4|0.2|150
Magerquark|67|12|4|0.2|250
Griechischer Joghurt 10 %|130|5|4|10|150
Hüttenkäse|98|12|3|4.3|100
Gouda|356|25|0.1|29|30
Mozzarella|250|18|1|19|125
Feta|265|16|1|22|50
Frischkäse|250|6|3|24|30
Parmesan|400|33|0|29|15
Ei|150|12.8|0.7|11|55
Rührei|175|11|1|14|120
Hähnchenbrust gebraten|165|31|0|3.6|150
Putenbrust Aufschnitt|105|22|1|1.5|40
Rinderhackfleisch|230|20|0|17|125
Gemischtes Hackfleisch|255|19|0|20|125
Rindersteak|155|24|0|6|200
Schweineschnitzel paniert|235|18|14|12|180
Kochschinken|110|20|1|3|40
Salami|380|21|1|33|30
Leberwurst|320|14|2|29|30
Bratwurst|300|13|1|27|120
Wiener Würstchen|280|13|1|25|50
Lachs|200|20|0|13|150
Thunfisch (Dose, eigener Saft)|110|25|0|1|120
Seelachs|80|18|0|0.8|150
Fischstäbchen|205|13|19|8|150
Garnelen|85|19|0|1|100
Tofu natur|130|14|2|8|125
Falafel|290|12|28|14|120
Hummus|270|7|12|21|50
Olivenöl|884|0|0|100|10
Rapsöl|884|0|0|100|10
Mayonnaise|720|1|2|79|15
Ketchup|105|1.3|24|0.1|20
Mandeln|600|21|6|52|25
Walnüsse|680|15|7|65|25
Erdnüsse geröstet|600|25|12|49|25
Vollmilchschokolade|540|7.5|57|31|20
Zartbitterschokolade 70 %|580|8|34|43|20
Gummibärchen|340|6.5|77|0.2|30
Kartoffelchips|535|6|50|33|50
Butterkeks|435|7|75|11|25
Käsekuchen|270|7|28|14|125
Apfelkuchen|230|3|34|9|125
Vanilleeis|205|3.5|23|11|100
Pizza Margherita|235|10|31|8|350
Pizza Salami|265|11|29|11|350
Döner Kebab|215|12|21|9|350
Hamburger|250|13|29|9|110
Currywurst|250|10|8|20|200
Lasagne|140|8|12|7|350
Spaghetti Bolognese|130|7|17|4|400
Linsensuppe|75|4.5|9|2|350
Gemüsesuppe|35|1.3|5|1|350
Kartoffelsalat|130|2|14|7|200
Sushi|150|5|27|2.5|250
Cola|42|0|10.6|0|330
Apfelschorle|27|0.1|6.5|0|300
Orangensaft|44|0.7|9|0.2|200
Bier Pils|43|0.5|3|0|500
Alkoholfreies Bier|26|0.4|5.5|0|500
Rotwein|83|0.1|2.5|0|200
Weißwein|80|0.1|2.6|0|200
Kaffee schwarz|2|0.1|0.3|0|200
Cappuccino|35|2|3|1.7|180
Latte macchiato|45|2.6|3.7|2.3|300
Zucker|400|0|100|0|5
Eiweißpulver|380|78|7|5|30`.split("\n").map((z, i) => { const [n, k, p, c, f, g] = z.split("|"); return { id: "b" + i, n, k: +k, p: +p, c: +c, f: +f, g: +g }; });
