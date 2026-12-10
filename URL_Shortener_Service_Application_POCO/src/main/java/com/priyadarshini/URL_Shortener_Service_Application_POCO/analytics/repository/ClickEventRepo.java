package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.repository;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.document.ClickEventDocument;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ClickEventRepo extends MongoRepository<ClickEventDocument, String> {
    long countByShortCode(String shortCode);
    List<ClickEventDocument> findByShortCode(String shortCode);
    long deleteByShortCodeIn(List<String> shortCodes);
    void deleteByShortCode(String shortCode);

    long countByQrId(Long qrId);
    List<ClickEventDocument> findByQrId(Long qrId);
    long deleteByQrId(Long qrId);
    long deleteByQrIdIn(List<Long> qrIds);
}