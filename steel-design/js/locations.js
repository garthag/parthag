/* Location presets: basic wind speed Vb (IS 875 Part 3:2015, Annex A / Fig 1)
 * and seismic zone (IS 1893 Part 1:2016, Annex E / Fig 1).
 * Values are INDICATIVE for the town centre – always verify against the
 * current wind-speed map and seismic zone map for the actual site.
 * [town, state, Vb (m/s), zone]
 */
(function (root) {
  'use strict';
  var T = [
    // Jharkhand / Bihar / West Bengal / Odisha
    ['Bokaro', 'Jharkhand', 47, 'III'], ['Dhanbad', 'Jharkhand', 47, 'III'], ['Jamshedpur', 'Jharkhand', 47, 'II'], ['Ranchi', 'Jharkhand', 39, 'II'],
    ['Hazaribagh', 'Jharkhand', 47, 'III'], ['Deoghar', 'Jharkhand', 47, 'III'], ['Giridih', 'Jharkhand', 47, 'III'],
    ['Patna', 'Bihar', 47, 'IV'], ['Gaya', 'Bihar', 39, 'III'], ['Muzaffarpur', 'Bihar', 47, 'IV'], ['Darbhanga', 'Bihar', 55, 'V'], ['Bhagalpur', 'Bihar', 47, 'III'], ['Barauni', 'Bihar', 47, 'IV'],
    ['Kolkata', 'West Bengal', 50, 'III'], ['Howrah', 'West Bengal', 50, 'III'], ['Asansol', 'West Bengal', 47, 'III'], ['Durgapur', 'West Bengal', 47, 'III'], ['Kharagpur', 'West Bengal', 50, 'III'],
    ['Haldia', 'West Bengal', 50, 'III'], ['Siliguri', 'West Bengal', 47, 'IV'], ['Darjeeling', 'West Bengal', 47, 'IV'],
    ['Bhubaneswar', 'Odisha', 50, 'III'], ['Cuttack', 'Odisha', 50, 'III'], ['Rourkela', 'Odisha', 39, 'II'], ['Sambalpur', 'Odisha', 39, 'II'], ['Angul', 'Odisha', 44, 'II'],
    ['Jharsuguda', 'Odisha', 39, 'II'], ['Paradip', 'Odisha', 50, 'III'], ['Puri', 'Odisha', 50, 'III'], ['Balasore', 'Odisha', 50, 'III'], ['Berhampur', 'Odisha', 50, 'II'],
    // Tamil Nadu / Puducherry
    ['Chennai', 'Tamil Nadu', 50, 'III'], ['Salem', 'Tamil Nadu', 39, 'III'], ['Erode', 'Tamil Nadu', 39, 'III'], ['Coimbatore', 'Tamil Nadu', 39, 'III'],
    ['Tiruppur', 'Tamil Nadu', 39, 'III'], ['Namakkal', 'Tamil Nadu', 39, 'III'], ['Karur', 'Tamil Nadu', 39, 'II'], ['Dharmapuri', 'Tamil Nadu', 39, 'III'], ['Krishnagiri', 'Tamil Nadu', 39, 'III'], ['Hosur', 'Tamil Nadu', 33, 'II'],
    ['Madurai', 'Tamil Nadu', 39, 'II'], ['Tiruchirappalli', 'Tamil Nadu', 47, 'II'], ['Thanjavur', 'Tamil Nadu', 50, 'II'], ['Tirunelveli', 'Tamil Nadu', 39, 'II'],
    ['Thoothukudi', 'Tamil Nadu', 50, 'II'], ['Vellore', 'Tamil Nadu', 39, 'III'], ['Kanchipuram', 'Tamil Nadu', 50, 'III'], ['Sriperumbudur', 'Tamil Nadu', 50, 'III'],
    ['Cuddalore', 'Tamil Nadu', 50, 'II'], ['Nagapattinam', 'Tamil Nadu', 50, 'II'], ['Dindigul', 'Tamil Nadu', 39, 'II'], ['Pollachi', 'Tamil Nadu', 39, 'III'], ['Ooty', 'Tamil Nadu', 39, 'III'],
    ['Puducherry', 'Puducherry', 50, 'II'],
    // Karnataka / Kerala / Andhra / Telangana
    ['Bengaluru', 'Karnataka', 33, 'II'], ['Mysuru', 'Karnataka', 33, 'II'], ['Mangaluru', 'Karnataka', 39, 'III'], ['Hubballi', 'Karnataka', 33, 'III'], ['Belagavi', 'Karnataka', 39, 'III'],
    ['Ballari', 'Karnataka', 33, 'II'], ['Tumakuru', 'Karnataka', 33, 'II'], ['Davanagere', 'Karnataka', 33, 'II'], ['Kalaburagi', 'Karnataka', 39, 'II'],
    ['Kochi', 'Kerala', 39, 'III'], ['Thiruvananthapuram', 'Kerala', 39, 'III'], ['Kozhikode', 'Kerala', 39, 'III'], ['Thrissur', 'Kerala', 39, 'III'], ['Palakkad', 'Kerala', 39, 'III'], ['Kollam', 'Kerala', 39, 'III'], ['Kannur', 'Kerala', 39, 'III'],
    ['Hyderabad', 'Telangana', 44, 'II'], ['Warangal', 'Telangana', 44, 'II'], ['Karimnagar', 'Telangana', 44, 'II'], ['Ramagundam', 'Telangana', 44, 'III'],
    ['Visakhapatnam', 'Andhra Pradesh', 50, 'II'], ['Vijayawada', 'Andhra Pradesh', 50, 'III'], ['Guntur', 'Andhra Pradesh', 50, 'III'], ['Nellore', 'Andhra Pradesh', 50, 'III'],
    ['Tirupati', 'Andhra Pradesh', 50, 'II'], ['Kurnool', 'Andhra Pradesh', 39, 'II'], ['Kakinada', 'Andhra Pradesh', 50, 'III'], ['Anantapur', 'Andhra Pradesh', 39, 'II'],
    // Maharashtra / Goa / Gujarat
    ['Mumbai', 'Maharashtra', 44, 'III'], ['Thane', 'Maharashtra', 44, 'III'], ['Navi Mumbai', 'Maharashtra', 44, 'III'], ['Pune', 'Maharashtra', 39, 'III'], ['Nagpur', 'Maharashtra', 44, 'II'],
    ['Nashik', 'Maharashtra', 39, 'III'], ['Aurangabad', 'Maharashtra', 39, 'II'], ['Solapur', 'Maharashtra', 39, 'III'], ['Kolhapur', 'Maharashtra', 39, 'III'], ['Amravati', 'Maharashtra', 44, 'II'],
    ['Chandrapur', 'Maharashtra', 44, 'II'], ['Ratnagiri', 'Maharashtra', 39, 'III'], ['Panaji', 'Goa', 39, 'III'], ['Vasco da Gama', 'Goa', 39, 'III'],
    ['Ahmedabad', 'Gujarat', 39, 'III'], ['Surat', 'Gujarat', 44, 'III'], ['Vadodara', 'Gujarat', 44, 'III'], ['Rajkot', 'Gujarat', 39, 'III'], ['Bhavnagar', 'Gujarat', 39, 'III'],
    ['Jamnagar', 'Gujarat', 39, 'IV'], ['Bhuj', 'Gujarat', 50, 'V'], ['Gandhidham', 'Gujarat', 50, 'V'], ['Kandla', 'Gujarat', 50, 'V'], ['Bharuch', 'Gujarat', 44, 'III'], ['Ankleshwar', 'Gujarat', 44, 'III'], ['Vapi', 'Gujarat', 44, 'III'],
    // North / Central
    ['Delhi', 'Delhi', 47, 'IV'], ['Noida', 'Uttar Pradesh', 47, 'IV'], ['Ghaziabad', 'Uttar Pradesh', 47, 'IV'], ['Gurugram', 'Haryana', 47, 'IV'], ['Faridabad', 'Haryana', 47, 'IV'],
    ['Panipat', 'Haryana', 47, 'IV'], ['Ambala', 'Haryana', 47, 'IV'], ['Hisar', 'Haryana', 47, 'III'], ['Rohtak', 'Haryana', 47, 'IV'],
    ['Chandigarh', 'Chandigarh', 47, 'IV'], ['Ludhiana', 'Punjab', 47, 'IV'], ['Amritsar', 'Punjab', 47, 'IV'], ['Jalandhar', 'Punjab', 47, 'IV'], ['Patiala', 'Punjab', 47, 'IV'], ['Bathinda', 'Punjab', 47, 'III'],
    ['Lucknow', 'Uttar Pradesh', 47, 'III'], ['Kanpur', 'Uttar Pradesh', 47, 'III'], ['Agra', 'Uttar Pradesh', 47, 'III'], ['Varanasi', 'Uttar Pradesh', 47, 'III'], ['Prayagraj', 'Uttar Pradesh', 47, 'III'],
    ['Meerut', 'Uttar Pradesh', 47, 'IV'], ['Moradabad', 'Uttar Pradesh', 47, 'IV'], ['Bareilly', 'Uttar Pradesh', 47, 'III'], ['Gorakhpur', 'Uttar Pradesh', 47, 'IV'], ['Jhansi', 'Uttar Pradesh', 47, 'II'], ['Aligarh', 'Uttar Pradesh', 47, 'III'],
    ['Dehradun', 'Uttarakhand', 47, 'IV'], ['Haridwar', 'Uttarakhand', 39, 'IV'], ['Roorkee', 'Uttarakhand', 39, 'IV'], ['Rudrapur', 'Uttarakhand', 47, 'IV'],
    ['Shimla', 'Himachal Pradesh', 39, 'IV'], ['Baddi', 'Himachal Pradesh', 47, 'IV'], ['Mandi', 'Himachal Pradesh', 39, 'V'], ['Jammu', 'Jammu & Kashmir', 39, 'IV'], ['Srinagar', 'Jammu & Kashmir', 39, 'V'],
    ['Jaipur', 'Rajasthan', 47, 'II'], ['Jodhpur', 'Rajasthan', 47, 'II'], ['Udaipur', 'Rajasthan', 47, 'II'], ['Kota', 'Rajasthan', 47, 'II'], ['Ajmer', 'Rajasthan', 47, 'II'], ['Bikaner', 'Rajasthan', 47, 'III'], ['Bhiwadi', 'Rajasthan', 47, 'IV'],
    ['Bhopal', 'Madhya Pradesh', 39, 'II'], ['Indore', 'Madhya Pradesh', 47, 'III'], ['Jabalpur', 'Madhya Pradesh', 47, 'III'], ['Gwalior', 'Madhya Pradesh', 47, 'II'], ['Ujjain', 'Madhya Pradesh', 47, 'II'], ['Pithampur', 'Madhya Pradesh', 47, 'III'], ['Satna', 'Madhya Pradesh', 47, 'II'],
    ['Raipur', 'Chhattisgarh', 39, 'II'], ['Bhilai', 'Chhattisgarh', 39, 'II'], ['Bilaspur', 'Chhattisgarh', 39, 'II'], ['Korba', 'Chhattisgarh', 39, 'II'], ['Raigarh', 'Chhattisgarh', 39, 'II'],
    // North-east / islands
    ['Guwahati', 'Assam', 50, 'V'], ['Dibrugarh', 'Assam', 44, 'V'], ['Silchar', 'Assam', 44, 'V'], ['Shillong', 'Meghalaya', 44, 'V'], ['Agartala', 'Tripura', 50, 'V'],
    ['Imphal', 'Manipur', 47, 'V'], ['Aizawl', 'Mizoram', 47, 'V'], ['Kohima', 'Nagaland', 44, 'V'], ['Itanagar', 'Arunachal Pradesh', 44, 'V'], ['Gangtok', 'Sikkim', 47, 'IV'],
    ['Port Blair', 'Andaman & Nicobar', 44, 'V']
  ];
  var LIST = T.map(function (r) { return { name: r[0], state: r[1], Vb: r[2], zone: r[3] }; });
  function find(q) {
    if (!q) return null;
    var k = String(q).toLowerCase().replace(/[^a-z]/g, '');
    var alias = { bangalore: 'bengaluru', mysore: 'mysuru', mangalore: 'mangaluru', trichy: 'tiruchirappalli', tuticorin: 'thoothukudi', calicut: 'kozhikode', trivandrum: 'thiruvananthapuram',
      cochin: 'kochi', vizag: 'visakhapatnam', bombay: 'mumbai', madras: 'chennai', calcutta: 'kolkata', gurgaon: 'gurugram', allahabad: 'prayagraj', pondicherry: 'puducherry', bokarosteelcity: 'bokaro', newdelhi: 'delhi', belgaum: 'belagavi', hubli: 'hubballi', gulbarga: 'kalaburagi', bellary: 'ballari', tumkur: 'tumakuru' };
    k = alias[k] || k;
    for (var i = 0; i < LIST.length; i++) if (LIST[i].name.toLowerCase().replace(/[^a-z]/g, '') === k) return LIST[i];
    for (i = 0; i < LIST.length; i++) if (LIST[i].name.toLowerCase().replace(/[^a-z]/g, '').indexOf(k) === 0 && k.length >= 3) return LIST[i];
    return null;
  }
  var api = { LIST: LIST, find: find };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Locations = api;
})(this);
