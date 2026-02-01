import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Alert, FlatList, Image, SafeAreaView, StatusBar, Modal } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [location, setLocation] = useState(null);
  const [galeria, setGaleria] = useState([]); // Estado para guardar a lista de fotos
  const [fotoSelecionada, setFotoSelecionada] = useState(null); // Estado para a foto em tela cheia
  const cameraRef = useRef(null);

  // SEU IP CONFIGURADO
  // IMPORTANTE: Troque o 192.168.1.X pelo seu IP local (veja no ipconfig)
  const API_URL = 'http://192.168.0.2:3000/registros'; // <--- COLOQUE SEU IP AQUI (Ex: 192.168.0.15)

  // Função para buscar a lista de fotos do servidor
  const atualizarGaleria = async () => {
    try {
      const response = await fetch(API_URL);
      const data = await response.json();
      setGaleria(data.reverse()); // Inverte para mostrar a mais recente primeiro
    } catch (error) {
      console.log('Erro ao carregar galeria:', error);
    }
  };

  useEffect(() => {
    (async () => {
      // 1. Pedir permissão da Câmera (se necessário)
      if (permission && !permission.granted) {
        await requestPermission();
      }
      
      // 2. Pedir permissão do GPS
      const { status: locationStatus } = await Location.requestForegroundPermissionsAsync();

      // 3. Pegar a localização atual assim que abrir
      if (locationStatus === 'granted') {
        let loc = await Location.getCurrentPositionAsync({});
        setLocation(loc);
        console.log('Localização obtida:', loc);
      }

      // 4. Carrega a galeria ao abrir o app
      atualizarGaleria();
    })();
  }, [permission]);

  // Função para excluir uma foto
  const handleExcluirFoto = async (id) => {
    Alert.alert(
      'Excluir',
      'Tem certeza que deseja apagar esta foto?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
              setFotoSelecionada(null);
              atualizarGaleria();
              Alert.alert('Sucesso', 'Foto excluída.');
            } catch (error) {
              Alert.alert('Erro', 'Não foi possível excluir.');
            }
          }
        }
      ]
    );
  };

  // Função para compartilhar a foto
  const handleCompartilharFoto = async (fotoBase64) => {
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Erro', 'Compartilhamento não disponível.');
      return;
    }

    try {
      const uri = FileSystem.cacheDirectory + 'temp_share.jpg';
      await FileSystem.writeAsStringAsync(uri, fotoBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg' });
    } catch (error) {
      console.log(error);
      Alert.alert('Erro', 'Detalhes: ' + error.message);
    }
  };

  // Função para tirar a foto e enviar os dados
  const handleEnviarDados = async () => {
    if (cameraRef.current) {
      try {
        // 1. Tirar a foto (com base64 para envio)
        const photo = await cameraRef.current.takePictureAsync({
          base64: true,
          quality: 0.5, // Qualidade 0.5 para a foto não ficar muito pesada
        });

        let currentLocation = location;

        // 2. Verificar se a localização já foi carregada
        if (!currentLocation) {
          try {
            // Tenta pegar a localização agora se ainda não tiver
            currentLocation = await Location.getCurrentPositionAsync({});
            setLocation(currentLocation);
          } catch (e) {
            Alert.alert('Erro', 'Não foi possível obter a localização. Verifique se o GPS está ativado.');
            return;
          }
        }

        console.log('Enviando dados para:', API_URL); // Isso vai aparecer no terminal para você conferir

        // 3. Enviar para o servidor
        const response = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            latitude: currentLocation.coords.latitude,
            longitude: currentLocation.coords.longitude,
            foto: photo.base64
          })
        });

        if (response.ok) {
          Alert.alert('Sucesso!', 'Foto salva na nuvem.');
          atualizarGaleria(); // Atualiza a lista na hora
        }
        else Alert.alert('Erro', 'O servidor não aceitou os dados.');

      } catch (error) {
        console.log(error);
        Alert.alert('Erro', 'Falha ao conectar com o servidor.');
      }
    }
  };

  if (!permission) {
    return <View style={styles.container}><Text>Solicitando permissões...</Text></View>;
  }
  if (!permission.granted) {
    return <View style={styles.container}><Text>Sem acesso à câmera ou GPS :(</Text></View>;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      
      {/* Modal de Tela Cheia */}
      <Modal 
        visible={fotoSelecionada !== null} 
        transparent={true} 
        animationType="fade"
        onRequestClose={() => setFotoSelecionada(null)}
      >
        <View style={styles.modalContainer}>
          <TouchableOpacity style={styles.closeBtn} onPress={() => setFotoSelecionada(null)}>
            <Text style={styles.closeText}>Fechar ✕</Text>
          </TouchableOpacity>
          {fotoSelecionada && (
            <>
              <Image 
                source={{ uri: `data:image/jpeg;base64,${fotoSelecionada.foto}` }} 
                style={styles.fullImage} 
                resizeMode="contain"
              />
              <TouchableOpacity style={styles.shareBtn} onPress={() => handleCompartilharFoto(fotoSelecionada.foto)}>
                <Text style={styles.shareText}>📤 Compartilhar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteBtn} onPress={() => handleExcluirFoto(fotoSelecionada.id)}>
                <Text style={styles.deleteText}>🗑 Excluir Foto</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </Modal>

      <View style={styles.header}>
        <Text style={styles.headerTitle}>CAPTURA DE FOTOS</Text>
      </View>

      {/* Visualização da Câmera */}
      <View style={styles.cameraContainer}>
        <CameraView style={styles.camera} facing="back" ref={cameraRef}>
          <View style={styles.overlay}>
            <TouchableOpacity style={styles.captureBtn} onPress={handleEnviarDados}>
              <Text style={styles.btnText}>📸 CAPTURAR</Text>
            </TouchableOpacity>
          </View>
        </CameraView>
      </View>
      
      {/* Lista de Fotos (Galeria) */}
      <View style={styles.listContainer}>
        <Text style={styles.listTitle}>Galeria Recente ({galeria.length})</Text>
        
        <FlatList
          data={galeria}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => setFotoSelecionada(item)}>
              <Image 
                source={{ uri: `data:image/jpeg;base64,${item.foto}` }} 
                style={styles.cardImage} 
              />
              <View style={styles.cardInfo}>
                <Text style={styles.cardDate}>{item.data}</Text>
                <View style={styles.tagContainer}>
                  <Text style={styles.tagText}>GPS</Text>
                </View>
                <Text style={styles.cardLoc}>{item.latitude}, {item.longitude}</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    paddingVertical: 20,
    backgroundColor: '#000000',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#333',
    elevation: 5,
    shadowColor: '#9d4edd',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
  },
  headerTitle: {
    color: '#9d4edd',
    fontSize: 22,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  cameraContainer: {
    height: 400,
    margin: 15,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#7b2cbf',
    backgroundColor: '#1a1a1a',
  },
  camera: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    padding: 20,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  captureBtn: {
    backgroundColor: '#7b2cbf',
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 50,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#9d4edd',
    shadowColor: '#9d4edd',
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 8,
  },
  btnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 1,
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 15,
  },
  listTitle: {
    color: '#e0aaff',
    marginBottom: 15,
    fontSize: 16,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    borderLeftWidth: 3,
    borderLeftColor: '#9d4edd',
    paddingLeft: 10,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: '#121212',
    marginBottom: 15,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  cardImage: {
    width: 70,
    height: 70,
    borderRadius: 10,
    marginRight: 15,
    borderWidth: 1,
    borderColor: '#333',
  },
  cardInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  cardDate: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 5,
  },
  cardLoc: {
    color: '#aaa',
    fontSize: 12,
    marginTop: 2,
  },
  tagContainer: {
    backgroundColor: '#240046',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 2,
  },
  tagText: {
    color: '#e0aaff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '80%',
  },
  closeBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 20,
    zIndex: 1,
  },
  closeText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  deleteBtn: {
    position: 'absolute',
    bottom: 40,
    backgroundColor: 'rgba(255, 0, 0, 0.8)',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#ff4d4d',
  },
  deleteText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  shareBtn: {
    position: 'absolute',
    bottom: 100,
    backgroundColor: '#7b2cbf',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#9d4edd',
  },
  shareText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  }
});
