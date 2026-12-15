import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Text,
  TextInput,
} from "react-native-paper";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createCloseAccountInstruction,
} from "@solana/spl-token";

import {
  API_BASE,
  DEMO_WALLET,
  useAlchemist,
} from "../alchemist/alchemistApi";
import { useAuthorization } from "../utils/useAuthorization";
import { useMobileWallet } from "../utils/useMobileWallet";

export function RentAlchemyScreen() {
  const { address, setAddress, loading, error, data, scanWallet } =
    useAlchemist();
  const { selectedAccount } = useAuthorization();
  const { connect, disconnect, signAndSendTransaction } = useMobileWallet();
  const [reclaiming, setReclaiming] = useState(false);
  const [lastSig, setLastSig] = useState("");
  const lastConnectedRef = useRef("");

  const connectedAddr = selectedAccount?.publicKey?.toBase58() ?? "";

  useEffect(() => {
    if (connectedAddr && connectedAddr !== lastConnectedRef.current) {
      lastConnectedRef.current = connectedAddr;
      void scanWallet(connectedAddr);
    }
  }, [connectedAddr, scanWallet]);

  const batch = (data?.empty_accounts_batch ?? []).slice(0, 15);
  const canReclaim = Boolean(
    connectedAddr && connectedAddr === data?.address && batch.length > 0
  );
  const batchSol = (batch.length * 0.00203928).toFixed(4);

  const handleReclaim = () => {
    if (!canReclaim || !selectedAccount) return;
    Alert.alert(
      "Confirm SOL Rent Reclaim",
      `Close ${batch.length} zero-balance SPL token accounts owned by your wallet (~${batchSol} SOL returned)?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign & Send",
          onPress: async () => {
            setReclaiming(true);
            setLastSig("");
            try {
              const conn = new Connection(
                `${API_BASE}/api/inquisitor/rpc`,
                "confirmed"
              );
              const {
                context: { slot: minContextSlot },
                value: { blockhash },
              } = await conn.getLatestBlockhashAndContext();
              const ownerPk = new PublicKey(connectedAddr);
              const tx = new Transaction({
                feePayer: ownerPk,
                recentBlockhash: blockhash,
              });
              for (const item of batch) {
                if (item.owner === connectedAddr) {
                  tx.add(
                    createCloseAccountInstruction(
                      new PublicKey(item.account),
                      ownerPk,
                      ownerPk,
                      [],
                      TOKEN_PROGRAM_ID
                    )
                  );
                }
              }
              const sig = await signAndSendTransaction(tx, minContextSlot);
              setLastSig(sig);
            } catch (e) {
              Alert.alert(
                "Reclaim failed",
                e instanceof Error ? e.message : String(e)
              );
            } finally {
              setReclaiming(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text variant="headlineSmall" style={styles.title}>
        Arcanum Crypto Alchemist
      </Text>
      <Text variant="bodySmall" style={styles.subtitle}>
        Turn empty SPL token accounts &amp; dead NFTs back into SOL — native on
        Seeker.
      </Text>

      <Card style={styles.card}>
        <Card.Content style={styles.gap}>
          <View style={styles.row}>
            {connectedAddr ? (
              <>
                <Button
                  mode="contained"
                  onPress={() => void scanWallet(connectedAddr)}
                  style={styles.flex1}
                >
                  Scan My Wallet ({connectedAddr.slice(0, 4)}…
                  {connectedAddr.slice(-4)})
                </Button>
                <Button mode="outlined" onPress={() => void disconnect()}>
                  Disconnect
                </Button>
              </>
            ) : (
              <Button
                mode="contained"
                onPress={() => void connect()}
                style={styles.flex1}
              >
                Connect Seeker / MWA Wallet
              </Button>
            )}
          </View>

          <TextInput
            mode="outlined"
            label="Solana wallet address"
            value={address}
            onChangeText={setAddress}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.row}>
            <Button
              mode="contained"
              onPress={() => void scanWallet(address)}
              loading={loading}
              disabled={loading}
              style={styles.flex1}
            >
              Inspect Vault
            </Button>
            <Button
              mode="outlined"
              onPress={() => void scanWallet(DEMO_WALLET)}
              disabled={loading}
            >
              Demo Vault
            </Button>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </Card.Content>
      </Card>

      {loading && <ActivityIndicator style={{ marginVertical: 20 }} />}

      {data?.ok && (
        <>
          {(data.warnings?.length ?? 0) > 0 && (
            <Card style={styles.warnCard}>
              <Card.Content>
                <Text style={styles.warnText}>
                  Notice: {data.warnings?.join(" · ")}
                </Text>
              </Card.Content>
            </Card>
          )}

          <Card style={styles.card}>
            <Card.Title
              title="SOL Rent Alchemy"
              subtitle={
                data.sol_price_usd != null
                  ? `SOL $${data.sol_price_usd.toFixed(2)}`
                  : "SOL price unavailable"
              }
            />
            <Card.Content style={styles.gap}>
              <View style={styles.statGrid}>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>RECLAIMABLE SOL</Text>
                  <Text style={styles.statGreen}>
                    +{data.reclaimable_sol} SOL
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>LIVE USD VALUE</Text>
                  <Text style={styles.statVal}>
                    {data.reclaimable_usd != null
                      ? `$${data.reclaimable_usd.toFixed(2)}`
                      : "Unavailable"}
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>EMPTY ACCOUNTS</Text>
                  <Text style={styles.statVal}>{data.empty_account_count}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>COLLECTIBLES</Text>
                  <Text style={styles.statVal}>
                    {data.wallet_nft_count} ({data.collection_count} sets)
                  </Text>
                </View>
              </View>

              <Button
                mode="contained"
                disabled={!canReclaim || reclaiming}
                loading={reclaiming}
                onPress={handleReclaim}
              >
                {canReclaim
                  ? `Reclaim Now (${batch.length} accts · ~${batchSol} SOL)`
                  : "Connect & Scan Your Wallet to Reclaim"}
              </Button>

              {lastSig ? (
                <Chip
                  icon="check-circle"
                  onPress={() =>
                    void Linking.openURL(`https://solscan.io/tx/${lastSig}`)
                  }
                >
                  Confirmed: {lastSig.slice(0, 8)}…{lastSig.slice(-6)} (Solscan
                  ↗)
                </Chip>
              ) : null}

              <View style={styles.guideBox}>
                <Text style={styles.guideTitle}>
                  3-Step SOL Rent Guide (0% Fee)
                </Text>
                <Text style={styles.guideStep}>
                  1. Why it&apos;s locked: Every SPL token or NFT opens an
                  account with ~0.00204 SOL rent. Selling leaves the empty shell
                  behind.
                </Text>
                <Text style={styles.guideStep}>
                  2. Safe reclaim: Solana&apos;s native CloseAccount only closes
                  balance=0 shells owned by your wallet — active tokens are
                  never touched.
                </Text>
                <Text style={styles.guideStep}>
                  3. Put SOL to work: Stake for native Solana yield or fund
                  Seeker dApp transactions.
                </Text>
              </View>
            </Card.Content>
          </Card>
        </>
      )}

      <Text style={styles.footer}>
        Action verdicts are Arcanum Crypto Alchemist calculations, not CoinGecko
        data. Data powered by CoinGecko API.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#060a14" },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  title: { color: "#22d3ee", fontWeight: "700" },
  subtitle: { color: "#8ea3c4", marginBottom: 4 },
  card: {
    backgroundColor: "#0c1324",
    borderColor: "rgba(56,189,248,0.2)",
    borderWidth: 1,
  },
  warnCard: {
    backgroundColor: "rgba(245,158,11,0.12)",
    borderColor: "rgba(245,158,11,0.4)",
    borderWidth: 1,
  },
  warnText: { color: "#fcd34d", fontSize: 12 },
  gap: { gap: 10 },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  flex1: { flex: 1 },
  errorText: { color: "#f43f5e", fontSize: 12 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statBox: {
    width: "48%",
    backgroundColor: "#111b33",
    borderRadius: 8,
    padding: 10,
  },
  statLabel: { color: "#8ea3c4", fontSize: 10, fontWeight: "600" },
  statGreen: { color: "#34d399", fontSize: 18, fontWeight: "700" },
  statVal: { color: "#e6eef8", fontSize: 16, fontWeight: "700" },
  guideBox: {
    backgroundColor: "#111b33",
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  guideTitle: { color: "#22d3ee", fontWeight: "700", fontSize: 12 },
  guideStep: { color: "#cbd5e1", fontSize: 11, lineHeight: 16 },
  footer: {
    color: "#64748b",
    fontSize: 11,
    textAlign: "center",
    marginTop: 8,
  },
});
