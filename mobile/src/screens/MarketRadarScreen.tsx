import React, { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Linking,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Card, Chip, Text } from "react-native-paper";

import { useAlchemist } from "../alchemist/alchemistApi";

type SortKey = "volume" | "floor" | "owners";

export function MarketRadarScreen() {
  const { data } = useAlchemist();
  const [sortBy, setSortBy] = useState<SortKey>("volume");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const markets = useMemo(() => {
    const list = [...(data?.solana_nft_market ?? [])];
    list.sort((a, b) =>
      sortBy === "floor"
        ? b.floor_sol - a.floor_sol
        : sortBy === "owners"
          ? b.owners - a.owners
          : b.volume_24h_sol - a.volume_24h_sol
    );
    return list;
  }, [data, sortBy]);

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Chip
          selected={sortBy === "volume"}
          onPress={() => setSortBy("volume")}
          compact
        >
          Top Volume
        </Chip>
        <Chip
          selected={sortBy === "floor"}
          onPress={() => setSortBy("floor")}
          compact
        >
          Highest Floor
        </Chip>
        <Chip
          selected={sortBy === "owners"}
          onPress={() => setSortBy("owners")}
          compact
        >
          Most Holders
        </Chip>
      </View>

      <FlatList
        data={markets}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {data
              ? "No Solana NFT markets returned."
              : "Scan a wallet on the Rent Alchemy tab to load live CoinGecko markets."}
          </Text>
        }
        renderItem={({ item }) => {
          const isOpen = expandedId === item.id;
          return (
            <Card style={styles.card}>
              <TouchableOpacity
                onPress={() =>
                  setExpandedId((cur) => (cur === item.id ? null : item.id))
                }
              >
                <Card.Content style={styles.row}>
                  {item.image ? (
                    <Image source={{ uri: item.image }} style={styles.avatar} />
                  ) : null}
                  <View style={styles.flex1}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.meta}>
                      {item.action} · {item.owners.toLocaleString()} owners
                    </Text>
                  </View>
                  <View style={styles.right}>
                    <Text style={styles.floor}>{item.floor_sol} SOL</Text>
                    <Text style={styles.meta}>
                      ${item.floor_usd.toLocaleString()} · Vol{" "}
                      {item.volume_24h_sol} SOL
                    </Text>
                  </View>
                </Card.Content>
              </TouchableOpacity>
              {isOpen && (
                <Card.Content style={styles.drawer}>
                  <Text style={styles.meta}>
                    Market Cap: ${(item.market_cap_usd ?? 0).toLocaleString()} ·
                    Supply: {(item.total_supply ?? 0).toLocaleString()}
                  </Text>
                  <Text style={styles.reason}>{item.reason}</Text>
                  <View style={styles.linkRow}>
                    <Text
                      style={styles.link}
                      onPress={() =>
                        void Linking.openURL(
                          item.coingecko_url ??
                            `https://www.coingecko.com/en/nft/${item.id}`
                        )
                      }
                    >
                      CoinGecko ↗
                    </Text>
                    <Text
                      style={styles.link}
                      onPress={() =>
                        void Linking.openURL(
                          item.tensor_url ??
                            `https://www.tensor.trade/trade/${item.id}`
                        )
                      }
                    >
                      Tensor ↗
                    </Text>
                    <Text
                      style={styles.link}
                      onPress={() =>
                        void Linking.openURL(
                          item.magiceden_url ??
                            `https://magiceden.io/marketplace/${item.id}`
                        )
                      }
                    >
                      Magic Eden ↗
                    </Text>
                  </View>
                </Card.Content>
              )}
            </Card>
          );
        }}
        ListFooterComponent={
          <Text style={styles.footer}>Data powered by CoinGecko API</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#060a14" },
  toolbar: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(56,189,248,0.16)",
  },
  list: { padding: 12, gap: 10, paddingBottom: 32 },
  empty: { color: "#8ea3c4", textAlign: "center", marginTop: 40 },
  card: {
    backgroundColor: "#0c1324",
    borderColor: "rgba(56,189,248,0.2)",
    borderWidth: 1,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#111b33" },
  flex1: { flex: 1 },
  right: { alignItems: "flex-end" },
  name: { color: "#e6eef8", fontWeight: "700", fontSize: 14 },
  floor: { color: "#34d399", fontWeight: "700", fontSize: 14 },
  meta: { color: "#94a3b8", fontSize: 11 },
  drawer: {
    borderTopWidth: 1,
    borderTopColor: "rgba(56,189,248,0.12)",
    marginTop: 8,
    paddingTop: 8,
    gap: 6,
  },
  reason: { color: "#cbd5e1", fontSize: 11 },
  linkRow: { flexDirection: "row", gap: 16, marginTop: 4 },
  link: { color: "#22d3ee", fontSize: 11, textDecorationLine: "underline" },
  footer: {
    color: "#64748b",
    fontSize: 11,
    textAlign: "center",
    marginTop: 12,
  },
});
