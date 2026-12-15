import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import React from "react";
import MaterialCommunityIcon from "@expo/vector-icons/MaterialCommunityIcons";

import { TopBar } from "../components/top-bar/top-bar-feature";
import { AlchemistProvider } from "../alchemist/alchemistApi";
import { RentAlchemyScreen } from "../screens/RentAlchemyScreen";
import { NftTriageScreen } from "../screens/NftTriageScreen";
import { MarketRadarScreen } from "../screens/MarketRadarScreen";

const Tab = createBottomTabNavigator();

export function HomeNavigator() {
  return (
    <AlchemistProvider>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          header: () => <TopBar />,
          tabBarStyle: {
            backgroundColor: "#0c1324",
            borderTopColor: "rgba(56,189,248,0.2)",
          },
          tabBarActiveTintColor: "#22d3ee",
          tabBarInactiveTintColor: "#8ea3c4",
          tabBarIcon: ({ focused, color, size }) => {
            switch (route.name) {
              case "Rent Alchemy":
                return (
                  <MaterialCommunityIcon
                    name={focused ? "flask" : "flask-outline"}
                    size={size}
                    color={color}
                  />
                );
              case "NFT Triage":
                return (
                  <MaterialCommunityIcon
                    name={focused ? "image-multiple" : "image-multiple-outline"}
                    size={size}
                    color={color}
                  />
                );
              case "Market Radar":
                return (
                  <MaterialCommunityIcon
                    name={focused ? "radar" : "chart-line"}
                    size={size}
                    color={color}
                  />
                );
            }
          },
        })}
      >
        <Tab.Screen name="Rent Alchemy" component={RentAlchemyScreen} />
        <Tab.Screen name="NFT Triage" component={NftTriageScreen} />
        <Tab.Screen name="Market Radar" component={MarketRadarScreen} />
      </Tab.Navigator>
    </AlchemistProvider>
  );
}
