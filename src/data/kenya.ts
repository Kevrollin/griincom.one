/** Kenyan administrative areas used for registration forms. */
export const COUNTIES = [
  'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa', 'Homa Bay', 'Isiolo', 'Kajiado',
  'Kakamega', 'Kericho', 'Kiambu', 'Kilifi', 'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale', 'Laikipia', 'Lamu',
  'Machakos', 'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa', "Murang'a", 'Nairobi', 'Nakuru',
  'Nandi', 'Narok', 'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu', 'Siaya', 'Taita-Taveta', 'Tana River',
  'Tharaka-Nithi', 'Trans Nzoia', 'Turkana', 'Uasin Gishu', 'Vihiga', 'Wajir', 'West Pokot',
]

/** Nakuru County sub-counties and wards (Griincom's home county). */
export const NAKURU_SUBCOUNTIES: Record<string, string[]> = {
  'Nakuru Town East': ['Biashara', 'Kivumbini', 'Flamingo', 'Menengai', 'Nakuru East'],
  'Nakuru Town West': ['Barut', 'London', 'Kaptembwo', 'Kapkures', 'Rhoda', 'Shaabab'],
  Bahati: ['Dundori', 'Kabatini', 'Kiamaina', 'Lanet/Umoja', 'Bahati'],
  Gilgil: ['Gilgil', 'Elementaita', 'Mbaruk/Eburu', 'Malewa West', 'Murindati'],
  Naivasha: ['Biashara', 'Hells Gate', 'Lake View', 'Maai Mahiu', 'Maiella', 'Olkaria', 'Naivasha East', 'Viwandani'],
  Njoro: ['Mau Narok', 'Mauche', 'Kihingo', 'Nessuit', 'Lare', 'Njoro'],
  Molo: ['Mariashoni', 'Elburgon', 'Turi', 'Molo'],
  Rongai: ['Menengai West', 'Soin', 'Visoi', 'Mosop', 'Solai'],
  Subukia: ['Subukia', 'Waseges', 'Kabazi'],
  'Kuresoi North': ['Kiptororo', 'Nyota', 'Sirikwa', 'Kamara'],
  'Kuresoi South': ['Amalo', 'Keringet', 'Kiptagich', 'Tinet'],
}

export const CROPS = [
  'Maize', 'Beans', 'Vegetables', 'Kales (sukuma wiki)', 'Cabbage', 'Tomatoes', 'Onions', 'Potatoes', 'Carrots',
  'Peas', 'Wheat', 'Avocado', 'Passion fruit', 'Coffee', 'Tea', 'Pyrethrum', 'Fodder / Napier', 'Spinach', 'Capsicum',
]

export const LIVESTOCK = ['Dairy cattle', 'Beef cattle', 'Poultry', 'Goats', 'Sheep', 'Pigs', 'Fish', 'Rabbits', 'Bees']

export const FARMING_INTERESTS = [
  'Organic fertilizer', 'BSF farming', 'Composting', 'Animal feed', 'Foliar feeding', 'Organic pest control',
  'Vertical gardens', 'Soil health', 'Market access', 'Training',
]

export const REGISTRATION_SOURCES = [
  'Field visit', 'Training session', 'Farmer group meeting', 'Agricultural show', 'Walk-in at facility',
  'Phone enquiry', 'Order desk', 'Partner referral', 'Programme enrolment',
]
