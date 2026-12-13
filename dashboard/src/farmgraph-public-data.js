/* Public historical district evidence; no synthetic observations or current stock claims. */
(function(g){'use strict';const D={
  "schema": 1,
  "release": "FarmGraph Public Evidence v1",
  "geography": "Historical 33-district reporting geography; not current district boundaries",
  "period": "2022-23",
  "rainPeriod": "2022",
  "sources": {
    "des": {
      "name": "Directorate of Economics & Statistics, Rajasthan — Agricultural Statistics 2022–23",
      "url": "https://rajas.rajasthan.gov.in/PDF/11222024122534PMAgriculturalStatistics.pdf",
      "pages": {
        "irrigation": "printed p11",
        "area": "printed p55",
        "rain": "printed p74",
        "kharif": "printed p77",
        "rabi": "printed p78"
      },
      "method": "Manually transcribed public numerical facts. All nine additive columns checked against published state totals."
    },
    "centroid": {
      "name": "Historical census district reference coordinates",
      "url": "https://github.com/sunny2309/datasets/blob/master/indian-census-data-with-geospatial-indexing/district%20wise%20population%20and%20centroids.csv"
    },
    "research": {
      "name": "Krishikosh research Table 3.1, location references",
      "url": "https://krishikosh.egranth.ac.in/server/api/core/bitstreams/3bd25939-d4b2-4b58-adec-a644fc3198b8/content#page=74"
    },
    "stations": {
      "name": "Published weather station locations",
      "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC11484962/"
    },
    "current": {
      "name": "Rajasthan state portal (41 districts)",
      "url": "https://rajasthan.gov.in/"
    },
    "registry": {
      "name": "RGAVP district master",
      "url": "https://rgavp.rajasthan.gov.in/Master/GetDistrictList"
    }
  },
  "totals": {
    "grossHa": 28171106,
    "netHa": 18422557,
    "irrigatedHa": 9500268,
    "kharifN": 589590,
    "kharifP": 290752,
    "kharifK": 8497,
    "rabiN": 729478,
    "rabiP": 209026,
    "rabiK": 11707
  },
  "currentAddedNames": [
    "Balotra",
    "Beawar",
    "Deeg",
    "Didwana-Kuchaman",
    "Khairthal-Tijara",
    "Kotputli-Behror",
    "Phalodi",
    "Salumbar"
  ],
  "districts": [
    {
      "id": "RJ-HIST-AJMER",
      "name": "Ajmer",
      "hi": "अजमेर",
      "lat": 26.1993,
      "lon": 74.699,
      "geoSource": "centroid",
      "grossHa": 785218,
      "netHa": 461626,
      "irrigatedHa": 166593,
      "rainNormalMm": 601.8,
      "rain2022Mm": 616.8,
      "kharif": {
        "N": 12079,
        "P": 9829,
        "K": 53
      },
      "rabi": {
        "N": 13060,
        "P": 4044,
        "K": 277
      }
    },
    {
      "id": "RJ-HIST-ALWAR",
      "name": "Alwar",
      "hi": "अलवर",
      "lat": 27.5527,
      "lon": 76.6536,
      "geoSource": "centroid",
      "grossHa": 918179,
      "netHa": 494284,
      "irrigatedHa": 460338,
      "rainNormalMm": 657.3,
      "rain2022Mm": 819.7,
      "kharif": {
        "N": 29608,
        "P": 18779,
        "K": 444
      },
      "rabi": {
        "N": 30075,
        "P": 5087,
        "K": 588
      }
    },
    {
      "id": "RJ-HIST-BANSWARA",
      "name": "Banswara",
      "hi": "बांसवाड़ा",
      "lat": 23.4536,
      "lon": 74.4425,
      "geoSource": "centroid",
      "grossHa": 393075,
      "netHa": 234346,
      "irrigatedHa": 156260,
      "rainNormalMm": 950.3,
      "rain2022Mm": 1068.4,
      "kharif": {
        "N": 21387,
        "P": 2518,
        "K": 96
      },
      "rabi": {
        "N": 22970,
        "P": 4170,
        "K": 315
      }
    },
    {
      "id": "RJ-HIST-BARAN",
      "name": "Baran",
      "hi": "बारां",
      "lat": 24.9802,
      "lon": 76.8621,
      "geoSource": "centroid",
      "grossHa": 664487,
      "netHa": 349996,
      "irrigatedHa": 339227,
      "rainNormalMm": 873.8,
      "rain2022Mm": 1177.4,
      "kharif": {
        "N": 27777,
        "P": 18702,
        "K": 372
      },
      "rabi": {
        "N": 38021,
        "P": 9073,
        "K": 460
      }
    },
    {
      "id": "RJ-HIST-BARMER",
      "name": "Barmer",
      "hi": "बाड़मेर",
      "lat": 25.7707,
      "lon": 71.503,
      "geoSource": "centroid",
      "grossHa": 1942116,
      "netHa": 1666677,
      "irrigatedHa": 324354,
      "rainNormalMm": 265.7,
      "rain2022Mm": 397.1,
      "kharif": {
        "N": 9829,
        "P": 2930,
        "K": 307
      },
      "rabi": {
        "N": 10946,
        "P": 2540,
        "K": 163
      }
    },
    {
      "id": "RJ-HIST-BHARATPUR",
      "name": "Bharatpur",
      "hi": "भरतपुर",
      "lat": 27.3241,
      "lon": 77.2175,
      "geoSource": "centroid",
      "grossHa": 667281,
      "netHa": 392383,
      "irrigatedHa": 368251,
      "rainNormalMm": 663.9,
      "rain2022Mm": 803.3,
      "kharif": {
        "N": 23093,
        "P": 13002,
        "K": 309
      },
      "rabi": {
        "N": 25942,
        "P": 5944,
        "K": 357
      }
    },
    {
      "id": "RJ-HIST-BHILWARA",
      "name": "Bhilwara",
      "hi": "भीलवाड़ा",
      "lat": 25.4512,
      "lon": 74.6395,
      "geoSource": "centroid",
      "grossHa": 787109,
      "netHa": 464458,
      "irrigatedHa": 264761,
      "rainNormalMm": 683.2,
      "rain2022Mm": 671.6,
      "kharif": {
        "N": 20585,
        "P": 8622,
        "K": 110
      },
      "rabi": {
        "N": 18932,
        "P": 5439,
        "K": 255
      }
    },
    {
      "id": "RJ-HIST-BIKANER",
      "name": "Bikaner",
      "hi": "बीकानेर",
      "lat": 28.1249,
      "lon": 73.2694,
      "geoSource": "centroid",
      "grossHa": 2202460,
      "netHa": 1651548,
      "irrigatedHa": 624355,
      "rainNormalMm": 243,
      "rain2022Mm": 479.7,
      "kharif": {
        "N": 25189,
        "P": 11353,
        "K": 239
      },
      "rabi": {
        "N": 35780,
        "P": 11621,
        "K": 464
      }
    },
    {
      "id": "RJ-HIST-BUNDI",
      "name": "Bundi",
      "hi": "बूंदी",
      "lat": 25.4858,
      "lon": 75.7998,
      "geoSource": "centroid",
      "grossHa": 506069,
      "netHa": 270370,
      "irrigatedHa": 263313,
      "rainNormalMm": 773.4,
      "rain2022Mm": 1058.3,
      "kharif": {
        "N": 27289,
        "P": 14192,
        "K": 311
      },
      "rabi": {
        "N": 34769,
        "P": 6928,
        "K": 412
      }
    },
    {
      "id": "RJ-HIST-CHITTORGARH",
      "name": "Chittorgarh",
      "hi": "चित्तौड़गढ़",
      "lat": 24.88,
      "lon": 74.63,
      "geoSource": "research",
      "grossHa": 677276,
      "netHa": 358460,
      "irrigatedHa": 303160,
      "rainNormalMm": 841.5,
      "rain2022Mm": 893.7,
      "kharif": {
        "N": 27791,
        "P": 12388,
        "K": 387
      },
      "rabi": {
        "N": 28047,
        "P": 10092,
        "K": 841
      }
    },
    {
      "id": "RJ-HIST-CHURU",
      "name": "Churu",
      "hi": "चूरू",
      "lat": 28.2933,
      "lon": 74.6585,
      "geoSource": "centroid",
      "grossHa": 1699134,
      "netHa": 1132779,
      "irrigatedHa": 266087,
      "rainNormalMm": 354.7,
      "rain2022Mm": 484.1,
      "kharif": {
        "N": 8893,
        "P": 3087,
        "K": 97
      },
      "rabi": {
        "N": 9907,
        "P": 2471,
        "K": 155
      }
    },
    {
      "id": "RJ-HIST-DAUSA",
      "name": "Dausa",
      "hi": "दौसा",
      "lat": 26.9123,
      "lon": 76.5734,
      "geoSource": "centroid",
      "grossHa": 403245,
      "netHa": 227377,
      "irrigatedHa": 143270,
      "rainNormalMm": 561,
      "rain2022Mm": 885.6,
      "kharif": {
        "N": 14596,
        "P": 6762,
        "K": 215
      },
      "rabi": {
        "N": 15785,
        "P": 3790,
        "K": 392
      }
    },
    {
      "id": "RJ-HIST-DHOLPUR",
      "name": "Dholpur",
      "hi": "धौलपुर",
      "lat": 26.7,
      "lon": 77.88,
      "geoSource": "research",
      "grossHa": 259579,
      "netHa": 158043,
      "irrigatedHa": 144935,
      "rainNormalMm": 744.5,
      "rain2022Mm": 725.7,
      "kharif": {
        "N": 10801,
        "P": 5153,
        "K": 331
      },
      "rabi": {
        "N": 13182,
        "P": 2400,
        "K": 343
      }
    },
    {
      "id": "RJ-HIST-DUNGARPUR",
      "name": "Dungarpur",
      "hi": "डूंगरपुर",
      "lat": 23.751,
      "lon": 73.8477,
      "geoSource": "centroid",
      "grossHa": 216147,
      "netHa": 128809,
      "irrigatedHa": 72149,
      "rainNormalMm": 728.9,
      "rain2022Mm": 870.7,
      "kharif": {
        "N": 1838,
        "P": 305,
        "K": 5
      },
      "rabi": {
        "N": 4937,
        "P": 611,
        "K": 29
      }
    },
    {
      "id": "RJ-HIST-SRI-GANGANAGAR",
      "name": "Sri Ganganagar",
      "hi": "श्रीगंगानगर",
      "lat": 29.9094,
      "lon": 73.88,
      "geoSource": "stations",
      "grossHa": 1309365,
      "netHa": 793068,
      "irrigatedHa": 672717,
      "rainNormalMm": 226.4,
      "rain2022Mm": 371.6,
      "kharif": {
        "N": 50591,
        "P": 23093,
        "K": 814
      },
      "rabi": {
        "N": 65408,
        "P": 25127,
        "K": 900
      }
    },
    {
      "id": "RJ-HIST-HANUMANGARH",
      "name": "Hanumangarh",
      "hi": "हनुमानगढ़",
      "lat": 29.1813,
      "lon": 74.7463,
      "geoSource": "centroid",
      "grossHa": 1443400,
      "netHa": 849626,
      "irrigatedHa": 492319,
      "rainNormalMm": 273.5,
      "rain2022Mm": 160,
      "kharif": {
        "N": 39460,
        "P": 17322,
        "K": 707
      },
      "rabi": {
        "N": 49617,
        "P": 17279,
        "K": 440
      }
    },
    {
      "id": "RJ-HIST-JAIPUR",
      "name": "Jaipur",
      "hi": "जयपुर",
      "lat": 27.0335,
      "lon": 75.7712,
      "geoSource": "centroid",
      "grossHa": 1165100,
      "netHa": 661428,
      "irrigatedHa": 310109,
      "rainNormalMm": 563.8,
      "rain2022Mm": 755.4,
      "kharif": {
        "N": 26388,
        "P": 13302,
        "K": 422
      },
      "rabi": {
        "N": 25833,
        "P": 7557,
        "K": 583
      }
    },
    {
      "id": "RJ-HIST-JAISALMER",
      "name": "Jaisalmer",
      "hi": "जैसलमेर",
      "lat": 26.869,
      "lon": 71.1837,
      "geoSource": "centroid",
      "grossHa": 1204056,
      "netHa": 863542,
      "irrigatedHa": 209235,
      "rainNormalMm": 185.5,
      "rain2022Mm": 382.1,
      "kharif": {
        "N": 5671,
        "P": 3848,
        "K": 12
      },
      "rabi": {
        "N": 11190,
        "P": 3401,
        "K": 14
      }
    },
    {
      "id": "RJ-HIST-JALORE",
      "name": "Jalore",
      "hi": "जालौर",
      "lat": 25.1257,
      "lon": 72.1416,
      "geoSource": "stations",
      "grossHa": 1001682,
      "netHa": 678742,
      "irrigatedHa": 384356,
      "rainNormalMm": 370,
      "rain2022Mm": 546.2,
      "kharif": {
        "N": 11486,
        "P": 3807,
        "K": 625
      },
      "rabi": {
        "N": 15752,
        "P": 4017,
        "K": 489
      }
    },
    {
      "id": "RJ-HIST-JHALAWAR",
      "name": "Jhalawar",
      "hi": "झालावाड़",
      "lat": 24.2473,
      "lon": 76.1124,
      "geoSource": "centroid",
      "grossHa": 689344,
      "netHa": 351133,
      "irrigatedHa": 331354,
      "rainNormalMm": 844.3,
      "rain2022Mm": 1450.6,
      "kharif": {
        "N": 24616,
        "P": 10971,
        "K": 158
      },
      "rabi": {
        "N": 35869,
        "P": 12436,
        "K": 670
      }
    },
    {
      "id": "RJ-HIST-JHUNJHUNU",
      "name": "Jhunjhunu",
      "hi": "झुंझुनूं",
      "lat": 28.1317,
      "lon": 75.4022,
      "geoSource": "stations",
      "grossHa": 701175,
      "netHa": 388820,
      "irrigatedHa": 251856,
      "rainNormalMm": 405.1,
      "rain2022Mm": 536.2,
      "kharif": {
        "N": 9065,
        "P": 3028,
        "K": 103
      },
      "rabi": {
        "N": 12507,
        "P": 2879,
        "K": 256
      }
    },
    {
      "id": "RJ-HIST-JODHPUR",
      "name": "Jodhpur",
      "hi": "जोधपुर",
      "lat": 26.6785,
      "lon": 73.0045,
      "geoSource": "centroid",
      "grossHa": 1941223,
      "netHa": 1428044,
      "irrigatedHa": 567196,
      "rainNormalMm": 313.7,
      "rain2022Mm": 400,
      "kharif": {
        "N": 23419,
        "P": 14683,
        "K": 275
      },
      "rabi": {
        "N": 28337,
        "P": 12203,
        "K": 373
      }
    },
    {
      "id": "RJ-HIST-KARAULI",
      "name": "Karauli",
      "hi": "करौली",
      "lat": 26.519,
      "lon": 76.9608,
      "geoSource": "centroid",
      "grossHa": 351441,
      "netHa": 201374,
      "irrigatedHa": 165471,
      "rainNormalMm": 670.7,
      "rain2022Mm": 751.8,
      "kharif": {
        "N": 12387,
        "P": 4904,
        "K": 62
      },
      "rabi": {
        "N": 15668,
        "P": 4067,
        "K": 121
      }
    },
    {
      "id": "RJ-HIST-KOTA",
      "name": "Kota",
      "hi": "कोटा",
      "lat": 25.1757,
      "lon": 76.1862,
      "geoSource": "centroid",
      "grossHa": 523135,
      "netHa": 272899,
      "irrigatedHa": 269698,
      "rainNormalMm": 732.4,
      "rain2022Mm": 1233.2,
      "kharif": {
        "N": 21778,
        "P": 14374,
        "K": 311
      },
      "rabi": {
        "N": 39212,
        "P": 10169,
        "K": 602
      }
    },
    {
      "id": "RJ-HIST-NAGAUR",
      "name": "Nagaur",
      "hi": "नागौर",
      "lat": 27.0786,
      "lon": 74.1422,
      "geoSource": "centroid",
      "grossHa": 1693063,
      "netHa": 1314037,
      "irrigatedHa": 351055,
      "rainNormalMm": 311.7,
      "rain2022Mm": 472.1,
      "kharif": {
        "N": 20678,
        "P": 12539,
        "K": 301
      },
      "rabi": {
        "N": 21182,
        "P": 9006,
        "K": 416
      }
    },
    {
      "id": "RJ-HIST-PALI",
      "name": "Pali",
      "hi": "पाली",
      "lat": 25.8049,
      "lon": 73.5529,
      "geoSource": "centroid",
      "grossHa": 831790,
      "netHa": 629336,
      "irrigatedHa": 184129,
      "rainNormalMm": 424.4,
      "rain2022Mm": 558.9,
      "kharif": {
        "N": 5814,
        "P": 4981,
        "K": 249
      },
      "rabi": {
        "N": 9321,
        "P": 2724,
        "K": 207
      }
    },
    {
      "id": "RJ-HIST-PRATAPGARH",
      "name": "Pratapgarh",
      "hi": "प्रतापगढ़",
      "lat": 24.05,
      "lon": 74.78,
      "geoSource": "research",
      "grossHa": 360629,
      "netHa": 189505,
      "irrigatedHa": 169309,
      "rainNormalMm": 844.9,
      "rain2022Mm": 1111.4,
      "kharif": {
        "N": 14656,
        "P": 4362,
        "K": 162
      },
      "rabi": {
        "N": 16698,
        "P": 4085,
        "K": 465
      }
    },
    {
      "id": "RJ-HIST-RAJSAMAND",
      "name": "Rajsamand",
      "hi": "राजसमंद",
      "lat": 25.2489,
      "lon": 73.9657,
      "geoSource": "centroid",
      "grossHa": 144772,
      "netHa": 94011,
      "irrigatedHa": 47199,
      "rainNormalMm": 567.8,
      "rain2022Mm": 646,
      "kharif": {
        "N": 3204,
        "P": 939,
        "K": 21
      },
      "rabi": {
        "N": 4626,
        "P": 953,
        "K": 30
      }
    },
    {
      "id": "RJ-HIST-SAWAI-MADHOPUR",
      "name": "Sawai Madhopur",
      "hi": "सवाई माधोपुर",
      "lat": 26.2511,
      "lon": 76.4219,
      "geoSource": "centroid",
      "grossHa": 431050,
      "netHa": 281817,
      "irrigatedHa": 268489,
      "rainNormalMm": 873.4,
      "rain2022Mm": 897.6,
      "kharif": {
        "N": 15780,
        "P": 9815,
        "K": 198
      },
      "rabi": {
        "N": 20250,
        "P": 4469,
        "K": 380
      }
    },
    {
      "id": "RJ-HIST-SIKAR",
      "name": "Sikar",
      "hi": "सीकर",
      "lat": 27.6464,
      "lon": 75.2932,
      "geoSource": "centroid",
      "grossHa": 821874,
      "netHa": 520931,
      "irrigatedHa": 246946,
      "rainNormalMm": 440.3,
      "rain2022Mm": 549.4,
      "kharif": {
        "N": 13714,
        "P": 4703,
        "K": 119
      },
      "rabi": {
        "N": 14876,
        "P": 4718,
        "K": 197
      }
    },
    {
      "id": "RJ-HIST-SIROHI",
      "name": "Sirohi",
      "hi": "सिरोही",
      "lat": 24.7977,
      "lon": 72.7531,
      "geoSource": "centroid",
      "grossHa": 239686,
      "netHa": 162969,
      "irrigatedHa": 106168,
      "rainNormalMm": 591.2,
      "rain2022Mm": 1064.5,
      "kharif": {
        "N": 4790,
        "P": 1795,
        "K": 221
      },
      "rabi": {
        "N": 8032,
        "P": 1731,
        "K": 123
      }
    },
    {
      "id": "RJ-HIST-TONK",
      "name": "Tonk",
      "hi": "टोंक",
      "lat": 26.1539,
      "lon": 75.7919,
      "geoSource": "centroid",
      "grossHa": 786949,
      "netHa": 495208,
      "irrigatedHa": 426007,
      "rainNormalMm": 668.3,
      "rain2022Mm": 857,
      "kharif": {
        "N": 15565,
        "P": 12394,
        "K": 394
      },
      "rabi": {
        "N": 18311,
        "P": 4830,
        "K": 272
      }
    },
    {
      "id": "RJ-HIST-UDAIPUR",
      "name": "Udaipur",
      "hi": "उदयपुर",
      "lat": 24.4408,
      "lon": 73.8403,
      "geoSource": "centroid",
      "grossHa": 409997,
      "netHa": 254911,
      "irrigatedHa": 149602,
      "rainNormalMm": 645,
      "rain2022Mm": 897.8,
      "kharif": {
        "N": 9773,
        "P": 2270,
        "K": 67
      },
      "rabi": {
        "N": 14436,
        "P": 3165,
        "K": 118
      }
    }
  ]
};
const nutrient=(r,s='annual')=>s==='annual'?nutrient(r,'kharif')+nutrient(r,'rabi'):Object.values(r[s]).reduce((a,b)=>a+b,0);
const metric=(label,hi,unit,calc)=>({label,hi,unit,calc});
const metrics={grossHa:metric('Gross cropped area','सकल फसल क्षेत्र','ha',r=>r.grossHa),netHa:metric('Net sown area','शुद्ध बोया क्षेत्र','ha',r=>r.netHa),irrigatedHa:metric('Net irrigated area','शुद्ध सिंचित क्षेत्र','ha',r=>r.irrigatedHa),irrigationPct:metric('Irrigation coverage','सिंचाई अनुपात','%',r=>100*r.irrigatedHa/r.netHa),croppingPct:metric('Cropping intensity','फसल सघनता','%',r=>100*r.grossHa/r.netHa),rainMm:metric('Rainfall in 2022','2022 की वर्षा','mm',r=>r.rain2022Mm),rainDeviation:metric('Rainfall departure from normal','सामान्य से वर्षा अंतर','%',r=>100*(r.rain2022Mm-r.rainNormalMm)/r.rainNormalMm),nutrientT:metric('Annual nutrient consumption','वार्षिक पोषक तत्व खपत','t nutrient',r=>nutrient(r)),kharifT:metric('Kharif nutrient consumption','खरीफ पोषक तत्व खपत','t nutrient',r=>nutrient(r,'kharif')),rabiT:metric('Rabi nutrient consumption','रबी पोषक तत्व खपत','t nutrient',r=>nutrient(r,'rabi')),intensity:metric('Nutrient use per gross cropped hectare','प्रति सकल फसल हेक्टेयर पोषक खपत','kg nutrient/ha',r=>1000*nutrient(r)/r.grossHa)};
const graph=r=>({nodes:[{id:r.id,type:'historical district',label:r.name},...([['area','Crop area',r.grossHa,'ha'],['water','Net irrigated area',r.irrigatedHa,'ha'],['rain','Rainfall 2022',r.rain2022Mm,'mm'],['kharif','Kharif nutrient consumption',nutrient(r,'kharif'),'t nutrient'],['rabi','Rabi nutrient consumption',nutrient(r,'rabi'),'t nutrient']].map(([k,label,value,unit])=>({id:r.id+':'+k,type:'public observation',label,value,unit,source:'des'}))),{id:r.id+':intensity',type:'derived',label:'Nutrient use intensity',value:metrics.intensity.calc(r),unit:'kg nutrient/ha'}],edges:[...['area','water','rain','kharif','rabi'].map(k=>({from:r.id,to:r.id+':'+k,rel:'HAS_OBSERVATION'})),...['area','kharif','rabi'].map(k=>({from:r.id+':'+k,to:r.id+':intensity',rel:'DERIVES'}))]});
function validate(){if(D.districts.length!==33||new Set(D.districts.map(r=>r.id)).size!==33)throw Error('district coverage');const s={grossHa:0,netHa:0,irrigatedHa:0,kharifN:0,kharifP:0,kharifK:0,rabiN:0,rabiP:0,rabiK:0};for(const r of D.districts){if(!(r.grossHa>=r.netHa&&r.netHa>=r.irrigatedHa&&r.rainNormalMm>0&&r.lat>=23&&r.lat<=30.3&&r.lon>=69&&r.lon<=78.5))throw Error(r.name);for(const v of Object.values(metrics))if(!Number.isFinite(v.calc(r)))throw Error('metric');for(const k of ['grossHa','netHa','irrigatedHa'])s[k]+=r[k];for(const t of ['kharif','rabi'])for(const k of ['N','P','K'])s[t+k]+=r[t][k];}for(const k of Object.keys(s))if(s[k]!==D.totals[k])throw Error('total '+k);return true;}
const api={D,metrics,nutrient,graph,validate};validate();if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.FarmGraphPublic=api;
})(typeof globalThis!=='undefined'?globalThis:this);