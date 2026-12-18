# Changelog 

## Version 1.0.0 (8/4/2026)
 - initial release

## Version 1.0.1 (8/7/2026)
- Bug fixes with certain variables
- Fixed color bar width and text size

## Version 1.0.2 (8/11/2026)
- Added improved mobile support for phone and tablet

## Version 1.1.0 (8/18/2026) 
- Added state level data for Census and FEMA data with plans for tract level data in the future

## Version 1.1.1 (8/30/2026) 
- Added Census Tract level data for Census and FEMA data for 2020-2024
- Plans to add features for more states selected at once and expanding to 2010-2019

## Version 1.1.2 (9/4/2026) 
- Heavily improved the Census Tract and County lag issue by switching libraries to MapLibre
- Added city names that adapt to zoom level
- Added improved filters for county and states
- Mobile Version was harmed due to the mapping library switch and is currently being fixed in the next update

## Version 1.1.3 (9/12/2026) [Event Selector Update]
- Fixed issue where statistics and time series tabs did not display census tract data properly
- Fixed issue where certain states could not be hovered over on the map display
- Added event selector mode to show specific events starting with just Hurricane Harvey and more to be added in the future

## Version 1.1.3.1 (9/18/2026) 
- Greatly expanded specific events adding multiple hurricanes and flood events
- Added drawing tool to select specific counties/tracts (BETA) 

## Version 1.1.3.2 (9/29/2026)
- Added more events to the event selector
- Greatly expanded analysis mode for event comparison
- Added nationwide NFIP data of policy holders

## Version 1.1.3.3 (10/1/2026) 
- Expanded the map size in the interface 
- Improved mobile controls (reduced colorbar size, tabs fixes, header rework, added button for filters when in mobile mode to limit scrolling)

## Version 1.1.3.4 (10/11/2026) 
- Added El Nino data from FEMA and NOAA
- Added Live earthquake feed to show counties with daily, weekly, and monthly statistics

## Version 1.1.4 (10/28/2026) [Global Update]
- Added global map mode to show country data
- Datasets added include UN, FAO, and more
- Added insurance popup upon clicking a geographic area
- Includes risk summaries as well as advising for underwriters

## Version 1.1.4.1 (10/30/2026)
- Greatly reworked insurance popup to include calculator to estimate home insurance rates (BETA)
- Reworked colorbar to allow users to make custom ranges for enhanced data exploration

## Version 1.1.4.2 (11/9/2026)
- Added reinsurance breakdown to insurance popup
- Reworked mobile bugs with not being able to click areas
- Reworked mobile bug with text not lining up on the screen

## Version 1.1.4.3 (11/12/2026)
- Added agricultural values to map dropdown
- Fixed bug with color bar sliders lagging
- More mobile bug fixes 

## Version 1.1.4.4 (11/19/2026)
- Added new map split and bivariate choropleth modes for variable comparison 
- Improved draw mode and header text

## Version 1.1.5 (12/4/2026) [Infrastructure Update]
- Added new infrastructure tab to view hospitals, fire stations, roads, shelters, etc.
- Various bug fixes to improve mobile
- Fixed bugs with data card layout

## Version 1.1.5.1 (12/14/2026) 
- Added new help button (accessed by "?" icon in the upper right) which allows users to search variables as well as view the source pages and open the map
- Added new game button (accessed by controller icon next to the ?) which allows users to access the learning games I have made for this website
- Games currently only include "peril duel", which is a daily guessing game where users guess higher or lower for certain US counties.

## Version 1.1.6 (12/18/2026) [Catastrophe Modeling Update]
- Added Cat Model tab on the upper header
- Allows for simulating, creating, and replaying disaster scenarios to see damages as well as insurance and reinsurance burdens
- BETA feature not currently tested for mobile
- Future update will involve changing domain off github hosted site
